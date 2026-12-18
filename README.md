# Backorder Audit (BYLT, 810 Texas DC)

A single web page that answers one question for every backordered line at 810:
**is it a true backorder, or does NetSuite need inventory moved from 811 or adjusted in?**

The page never connects to NetSuite or Avectous. You upload files, and the page matches them in your browser.
Shipment files are saved in your browser (IndexedDB), so you only upload new days. NetSuite files are uploaded fresh each run.

---

## 1. Create two NetSuite saved searches (one time)

### Search 1: BYLT Backorder Audit – Lines (Transaction search)

**Shortcut:** a copy of **All Backorders AZF** (customsearch6138) also works. Add Partially Fulfilled and Pending Billing/Partially Fulfilled to its Status filter. The page reads its column names (Shopify Order #, SKU, Backorder Qty, WMS Export Date). Adding Internal ID and Document Number gives clickable NetSuite links.

Or build it from scratch:

**Criteria**
| Filter | Value |
|---|---|
| Type | Sales Order |
| Main Line | false |
| Tax Line | false |
| Shipping Line | false |
| Status | any of Pending Fulfillment, Partially Fulfilled, Pending Billing/Partially Fulfilled |
| Location | 810 Texas DC |
| Closed | false |
| Class | none of 800 WHOLESALE |
| Item : Type | any of Inventory Item, Assembly/Bill of Materials |
| Item : Name | does not start with GWP |
| Date | on or after 8/1/2026 |
| Formula (Numeric) | greater than 0 → `NVL({quantity},0)-NVL({quantityshiprecv},0)-NVL({quantitycommitted},0)` |

**Results** (column labels must match; the page looks for these names)
| Field | Custom label |
|---|---|
| Internal ID | Internal ID |
| Document Number | Document Number |
| PO/Check Number | PO/Check Number |
| Date | Date |
| Status | Status |
| WMS Export Date | WMS Export Date |
| Item | Item |
| Frozen Backorder (line) | Frozen Backorder |
| Formula (Numeric): same formula as above | Unfulfilled Qty |

### Search 2: BYLT Backorder Audit – Stock (Item search)

**Criteria**
| Filter | Value |
|---|---|
| Type | any of Inventory Item, Assembly/Bill of Materials |
| Inactive | false |
| Inventory Location | any of 810 Texas DC, 811 Wholesale |

**Results**
| Field | Custom label |
|---|---|
| Name | Name |
| Inventory Location | Inventory Location |
| Location Available | Location Available |
| Location On Hand | Location On Hand |

---

## 2. Put the site on Netlify (one time)

1. Go to app.netlify.com → **Add new site → Deploy manually**.
2. Drag this whole folder onto the page.
3. Rename the site under **Site configuration → Change site name**, e.g. `bylt-backorder-audit`.

There is no server code, no API keys and no environment variables. Data never leaves the browser of the person using it.

---

## 3. Each time you audit

1. Export **Shipment Details** from Avectous for any days not yet uploaded. Drop the file(s) on the first box.
   The first time, upload everything back to the oldest open order (about 2 minutes for 3 months of files).
2. Run both saved searches → **Export → CSV**. Drop them on boxes 2 and 3.
3. Click **Run audit**. Work the lists:
   - **Move 811 → 810**: one inventory transfer per SKU, then fulfill the orders.
   - **Adjust in at 810**: Kevin approves the +qty adjustment, then fulfill.
   - **Fulfill only**: 810 already has the stock. Unfreeze if frozen, then fulfill.
   - **True backorder**: export for CX.
   - **Waiting at Avectous**: nothing to do yet.

Saved shipments live only in the browser you used. A different computer or browser starts empty.
"Clear saved shipments" wipes them.

## How each line is decided

| NetSuite line | Avectous shipments | Result |
|---|---|---|
| Sent to Avectous | Item shipped on that order | Needs stock at 810: Fulfill only (810 has it) → Move (811 has it) → Adjust in (neither) |
| Sent to Avectous | Order shipped without the item | True backorder |
| Sent to Avectous | Order not in any upload | Waiting at Avectous |
| Never sent | — | Move if 811 has stock (so it can release), otherwise True backorder |

Matching is by Shopify order # (PO/Check Number) and SKU. Wholesale (channel 800) shipments are ignored.

---

## Password protection and shared storage

- **Password:** a Netlify Edge Function (`netlify/edge-functions/auth.js`) shows a BYLT sign-in page to anyone without the login cookie. Sign-in lasts 30 days. Set `SITE_PASSWORD` and `AUTH_SECRET` in Netlify → Environment variables.
- **Shared shipments:** uploads are saved in Netlify Blobs (store `shipments`, one entry per ship date) through `netlify/functions/ship.mjs`. Everyone who signs in sees the same shipments. Duplicate lines are ignored. Each browser keeps a copy and downloads only ship dates that changed.
- **Deploy from GitHub**, not drag and drop. Drag and drop doesn't run functions, so the password and shared storage would not work.
