# Wishlist API

All wishlist endpoints require an authenticated user. State-changing requests use
the same HttpOnly authentication cookie and CSRF headers as the authentication API.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/wishlist` | Retrieve the current user's wishlist; creates an empty wishlist on first read if one does not exist. |
| `POST` | `/api/v1/wishlist/items` | Add a product. Body: `{ "productId": "<id>" }`. |
| `DELETE` | `/api/v1/wishlist/items/:productId` | Remove a saved product. |
| `DELETE` | `/api/v1/wishlist` | Clear the current user's wishlist. |

Each user has one wishlist. Duplicate product additions return a conflict.
Wishlist documents store only product references and their added dates; current
product details in the response are loaded from the product collection. Products
that are inactive or deleted remain in the wishlist response with an availability
status and can still be removed.

Successful responses use the standard API envelope and return `data.wishlist`.
