# Starter-catalogue photos

Openly licensed photos from Wikimedia Commons (CC0, public domain, CC BY, CC BY-SA), reviewed by hand. Photos showing an identifiable brand or model were excluded. Each listing that uses them carries `representativeImages: true`. The product page shows "Representative image" with the photographer credit, and every credit is listed at `/photo-credits`.

- The credits manifest lives in `backend/src/seeds/data/catalog-photos.json`.
- On the server these files live in `/srv/zorinmart/uploads/catalog/` and are served at `/uploads/catalog/`.

To reseed:

```
docker compose exec -T api node src/scripts/seed-catalog.js
```

To remove the whole starter catalogue:

```
docker compose exec -T api node src/scripts/seed-catalog.js --remove
```

Removal keeps real sellers and buyer enquiries.
