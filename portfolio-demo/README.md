# E-Store | Interactive portfolio demo

**[Open live shop](https://e-store-tech.netlify.app/)**

![Desktop storefront](docs/desktop.png)

[Mobile preview](docs/mobile.png)

## Features

- 22 sample electronics products in four categories, with local WebP product photos.
- Responsive product search, category filters, product details and saved items.
- Cart, sample checkout, stock changes and browser-local order history.
- Browser-local customer samples and data-model view.

## Architecture

```text
HTML / CSS / JavaScript
        |
        v
Catalog, filtering and shopping-cart logic
        |
        v
Browser localStorage (sample orders, stock, saved items)
```

The original Node/Express/MySQL course project remains in the repository root. The deployed E-Store portfolio demo is independent: it does not connect to a production backend or process payments. All customer and order records are fictional.

## Run locally

```bash
cd portfolio-demo
python -m http.server 8000
```

Open http://localhost:8000/. Product image attribution: [credits](images/credits.txt).

