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


## Automated checks

The [E-Store Demo CI workflow](https://github.com/RaghuVamshi-gif/E-commerce-website/actions/workflows/demo-ci.yml) checks JavaScript syntax and runs three Playwright smoke tests: catalog/assets and filters, wishlist/details/checkout with inventory and persistence, and responsive mobile navigation. Tests start an isolated localhost server, run offline from any production integration, and use only fictional data. The original Express/MySQL backend is not covered by these tests.

To run the same checks locally with Node.js 24:

```bash
# From the portfolio-demo directory:
node --check app.js
cd tests
npm ci
npx playwright install chromium
npm test
```
