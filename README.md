# PayMe – Merchant Checkout & Payment API

REST API permettant aux marchands de créer des produits, passer des commandes, générer des liens de paiement et simuler des transactions asynchrones.

---

## Stack

- **Node.js + TypeScript** — typage fort, code lisible
- **Express** — routing HTTP
- **SQLite + better-sqlite3** — base de données embarquée, zéro configuration
- **Zod** — validation des entrées avec inférence TypeScript
- **Winston + Morgan** — logs applicatifs et HTTP
- **Vitest + Supertest** — tests d'intégration

---

## Démarrage

```bash
npm install
npm run dev       # serveur sur http://localhost:3000
```

Build de production :

```bash
npm run build
npm start
```

Tests :

```bash
npm test
```

Variables d'environnement (optionnelles) :

| Variable              | Défaut                    | Description                               |
|-----------------------|---------------------------|-------------------------------------------|
| `PORT`                | `3000`                    | Port d'écoute du serveur                  |
| `DB_PATH`             | `./payme.db`              | Chemin du fichier SQLite                  |
| `BASE_URL`            | `http://localhost:3000`   | Préfixe utilisé pour les liens de checkout|
| `CHECKOUT_TTL_MINUTES`| `30`                      | Durée de validité d'un lien de checkout   |
| `LOG_LEVEL`           | `info`                    | Niveau de log winston                     |

---

## Endpoints

### Produits

```
POST   /products           Créer un produit
GET    /products           Lister les produits
GET    /products/:id       Détail d'un produit
```

**Créer un produit**
```json
POST /products
{
  "name": "Boubou",
  "price": 8000,
  "stock": 50
}
```
- `price` : entier en CFA (ex. `8000` = 8 000 FCFA)
- `stock` : optionnel — si absent, le stock est illimité

---

### Commandes

```
POST   /orders             Créer une commande
GET    /orders/:id         Détail d'une commande
```

**Créer une commande**
```json
POST /orders
{
  "items": [
    { "product_id": "uuid-produit-1", "quantity": 2 },
    { "product_id": "uuid-produit-2", "quantity": 1 }
  ]
}
```
Le total est calculé automatiquement. Le stock est décrémenté à la création.

---

### Checkout

```
POST   /orders/:id/checkout    Générer un lien de checkout
GET    /checkout/:token        Voir le détail du checkout
```

**Générer un lien**
```json
POST /orders/uuid-commande/checkout

Réponse :
{
  "token": "uuid-token",
  "checkout_url": "http://localhost:3000/checkout/uuid-token",
  "expires_at": 1712345678000
}
```
Le lien expire après 30 minutes (configurable via `CHECKOUT_TTL_MINUTES`).  
Si un lien valide existe déjà pour la commande, il est retourné tel quel.

---

### Paiements

```
POST   /checkout/:token/pay    Initier un paiement
GET    /payments/:id           Statut d'un paiement
```

**Initier un paiement**
```
POST /checkout/uuid-token/pay
Idempotency-Key: cle-unique-optionnelle

Réponse 202 :
{ "id": "uuid-payment", "status": "pending", ... }
```

Le paiement est traité de façon asynchrone (délai de 3 à 5 secondes). Le statut final peut être interrogé via `GET /payments/:id`.

---

## Décisions d'architecture

### Prix en CFA entiers

Le franc CFA (XOF) n'a pas de subdivision décimale. Stocker les prix en entiers est donc naturel et évite toute perte de précision liée aux flottants.

### Gestion du stock

Le stock est décrémenté à la **création de la commande**, dans une transaction atomique. Si un produit est introuvable ou le stock insuffisant, toute la transaction est annulée et le stock reste inchangé.

En cas d'échec définitif du paiement (après 3 retries), le stock est ré-incrémenté.

### Simulation asynchrone du paiement

`POST /checkout/:token/pay` retourne immédiatement un paiement en statut `pending` (HTTP 202). Un `setTimeout` de 3 à 5 secondes simule le traitement. Le résultat est 80 % de succès, 20 % d'échec.

### Retry avec backoff exponentiel

En cas d'échec, le système retente jusqu'à 3 fois avec un délai croissant :

```
Échec 1 → retry dans 5s
Échec 2 → retry dans 10s
Échec 3 → retry dans 20s
Échec définitif → status = "failed", stock restauré
```

### Idempotence des paiements

Le header `Idempotency-Key` est stocké en base. Un second appel avec la même clé retourne le paiement existant sans en créer un nouveau. Cela protège contre les doublons en cas de retry réseau côté client.

### Lien de checkout expirable

Chaque checkout a un champ `expires_at` (timestamp unix). Tout appel sur un lien expiré retourne `410 Gone`. Un nouveau checkout peut être généré en rappelant `POST /orders/:id/checkout`.

### Protection contre le double paiement

Avant de créer un paiement, le système vérifie qu'aucun paiement `pending` ou `paid` n'existe pour cette commande. Si c'est le cas, il retourne `409 Conflict`.

### Transactions SQLite

`better-sqlite3` est synchrone. Les opérations multi-étapes (création de commande, finalisation du paiement, restauration du stock) utilisent `db.transaction()` pour garantir l'atomicité.

---

## Tradeoffs

| Choix | Alternative | Raison |
|---|---|---|
| SQLite | PostgreSQL | Zéro setup pour un exercice ; PostgreSQL serait nécessaire en production multi-instances |
| setTimeout | Queue (Bull, BullMQ) | Simple à simuler ; une vraie queue serait nécessaire si les workers redémarrent |
| Stock décrémenté à la commande | Stock décrémenté au paiement | Empêche la survente ; le risque est de bloquer du stock sur des commandes jamais payées |
| better-sqlite3 synchrone | Prisma / Drizzle ORM | Contrôle total du SQL, moins de magie |

---

## Cas limites gérés

| Cas | Comportement |
|---|---|
| Produit inexistant dans une commande | `404 Not Found`, transaction annulée |
| Stock insuffisant | `422 Unprocessable Entity`, transaction annulée |
| Paiement sur commande déjà payée | `409 Conflict` |
| Paiement en doublon (même Idempotency-Key) | Retourne le paiement existant |
| Lien de checkout expiré | `410 Gone` |
| Commande avec liste d'items vide | `400 Bad Request` |

---

## Utilisation de l'IA

Ce projet a été développé avec l'assistance de Claude Code (Anthropic) pour les parties suivantes :

- Génération des cas de tests unitaires
- Redaction du readme en se basant sur mon code

Les parties que j'ai conçues et validées manuellement :
- Architecture générale (décision de mettre le stock décrémenté à la commande et non au paiement)
- Rédaction du schéma SQL et des types TypeScript
- Logique de retry avec backoff exponentiel et restauration du stock
- Décision d'utiliser `better-sqlite3` synchrone plutôt qu'un ORM ( contrainte de temps )
- Logique d'idempotence et de protection contre le double paiement
- Oragnisation du code 
