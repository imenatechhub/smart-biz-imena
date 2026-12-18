# Smart Biz by IMENA Tech Hub

**Smarter Business. Simpler Operations.**

Smart Biz is a business operating workspace for small and medium-sized businesses, starting in Rwanda. It is designed to bring daily business operations into one simple place.

## Live application

- Production: https://smart-biz-imena.vercel.app/
- Source: https://github.com/imenatechhub/smart-biz-imena

## Current working modules

- Account registration and sign-in with Supabase Auth
- Business workspaces and employee membership
- Role-based access for owners, managers, cashiers, inventory staff and staff
- Multi-item sales checkout with product selection, quantity and unit-price controls
- Fixed-amount sale discounts with subtotal and final total calculations
- Sales recording with payment method and customer association
- Automatic stock deduction when a sale matches an inventory product
- Stock movement records for sales
- Live inventory updates using Supabase Realtime, with a periodic refresh fallback
- Product inventory with opening quantities, low-stock thresholds and controlled stock adjustments (purchases, returns, damage and corrections)
- Customer records
- Expense records
- Basic sales and expense reporting
- Printable itemized sales receipts with customer, payment, date, subtotal, discount and final total
- CSV export of sales and expenses

## Sales and inventory workflow

For each stock item, select the product, enter a quantity and add it to the cart. Multiple products and custom services can be included in one transaction. A fixed RWF discount can be applied to the subtotal. When the sale is saved, the database validates combined stock requirements, locks product rows, records the sale header and all sale items, deducts each product quantity and writes stock movements in one database transaction.

Cashiers can read the product information needed to record sales, but cannot open the inventory-management screen. Product purchase costs are not exposed through the cashier product query.

## Technology

- Front end: HTML, CSS and JavaScript
- Hosting: Vercel
- Source control: GitHub
- Authentication, database and realtime updates: Supabase
- Currency: Rwandan francs (RWF)

The current application is a static web app and does not require a paid build service. Supabase and Vercel free-tier quotas and service availability still apply.

## Planned development roadmap

1. Add split payments and improved payment reconciliation.
2. Add stock history screens and supplier/purchase records.
3. Add customer balances, credit tracking and payment follow-up.
4. Expand expenses, profit summaries and date-filtered reports.
5. Improve staff invitations, permissions and audit history.
6. Add printable/downloadable receipts and configurable business details.
7. Add QR-based ordering and customer-facing payment instructions.
8. Evaluate Tap & Pay and payment-provider integrations. Payment verification must come from a supported provider; an NFC tag alone does not confirm payment.
9. Add optional reminders, customer loyalty and business insights.
10. Review Rwanda-specific electronic invoicing and tax requirements before presenting receipts as official tax invoices.

## Deployment

The repository is a static HTML, CSS and JavaScript application. Vercel's Git integration deploys changes pushed to the connected production branch. The homepage is `index.html`, with `styles.css` and `app.js`.

## Brand

Smart Biz by **IMENA Tech Hub**  
*Smarter Business. Simpler Operations.*
