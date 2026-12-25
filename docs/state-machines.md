# State machines

This page lists each part of the store that has states: what the states are, what leads from one to the next, what the visitor sees, and the file.

## An order

The table of steps is in `engine/src/orders.rs`. A test checks every pair of steps.

```mermaid
stateDiagram-v2
  state "return asked" as asked
  [*] --> placed
  placed --> packed
  placed --> cancelled
  packed --> sent
  packed --> cancelled
  sent --> arriving
  arriving --> delivered
  delivered --> asked: in the first 60 days
  asked --> returned
  asked --> delivered: 'Cancel the return'
```

| Step | Button that leads there | The visitor sees |
| --- | --- | --- |
| placed | 'Place demo order' on the checkout | 'Order placed' and a thank-you page |
| packed | 'Pack it': order page, store manager | 'Packed' |
| sent | 'Ship it': order page, store manager | 'On its way' |
| arriving | 'Load the van': order page, store manager | 'Out for delivery' |
| delivered | 'Mark as delivered': order page, store manager. After a return is asked: 'Cancel the return' on the order page | 'Delivered on' and the date |
| cancelled | 'Cancel order': order page, store manager, after a question | 'Cancelled. Nothing was charged' |
| return asked | 'Return items': order page only, after a question | 'Return started' |
| returned | 'Refund it': order page, store manager | 'Returned. Your refund is on its way' |

- The engine checks only the table. It does not know who asks. The order page offers the steps of the store too, under 'Demo: move this order to the next step'.
- A cancelled or returned order puts its units back in the stock.
- The number of days for a return is in `catalog/store.json`.
- A step on a made-up order of the manager saves a copy of it. Made-up orders never show in the orders of the visitor.

## A line of the cart

Files: `engine/src/checkout.rs`, `engine/src/basket.rs`, `web/src/cart/CartLine.vue`.

| State | How it gets there | The visitor sees |
| --- | --- | --- |
| In the cart | 'Add to cart', 'Move to cart', 'Buy again' | Quantity, price, 'Save for later', 'Remove' |
| Few left | Stock is 4 or less | 'Only N left' |
| Lowered | The stock, or the limit of 20 for one line, is less than the number asked for | The smaller number and a notice |
| Sold out | Stock is 0 | 'Now sold out. Save it for later or remove it.' The line takes no part in the sums |
| For later | 'Save for later' | 'Move to cart', or 'Sold out' with the button off |
| Removed | 'Remove', 'Empty cart' | A message with 'Undo' |
| Dropped | The product or colour is not in the catalogue any more | A notice on the cart page |

Stock changes with an order, a cancelled or returned order, and the store manager. The cart keeps the number that the visitor asked for. When stock comes back, the line shows it again.

## A page

Files: `web/src/main.ts`, `web/src/shop/page.ts`, `web/public/early.js`, `web/src/App.vue`, `scripts/site/build.ts`.

| State | How it starts | The visitor sees |
| --- | --- | --- |
| Finished page | The host sends the HTML file of the address | The whole page, before any script |
| Taken over | The scripts load and take the HTML and its data block | The same page. Buttons work |
| Asks page | The address has a query and the route has `asks` | The parts that depend on the query stay hidden until they are right, at most 8 seconds |
| Shell | An address `/orders/:number` | The frame, then the order |
| Waiting | The next page takes more than 0.12 seconds | A bar of ten colours at the top |
| Failed, later page | The data of the next page does not come | A message. The old page stays |
| Failed, first page | The script of the page or the data of an asks page does not come. On a page with the visitor's own things: the engine does not start. When this comes right after the visitor went on to another page, it waits 10 seconds, because Safari stops the loads then | 'This page didn't load', one sentence why, and the button 'Try again' |
| Newer version | A script of the next page is gone | The browser opens the address again |
| Not found | No such product, department or address | 'We can't find this page' |

## The engine

Files: `web/src/shop/store.ts`, `web/src/engine/client.ts`, `web/src/engine/worker.ts`, `engine/src/save.rs`.

```mermaid
stateDiagram-v2
  [*] --> starting: a page needs it, or the browser has time
  starting --> ready: catalogue and saved state are read
  starting --> failed: a file does not load
  ready --> down: the worker breaks
  failed --> starting: the next page or button that needs it
  failed --> [*]: reload
  down --> [*]: reload
```

| State | The visitor sees |
| --- | --- |
| Starting | Cart, saved items and orders are not there yet |
| Ready | The store works |
| Failed to start | 'The store didn't load completely. Check your connection and try again.' Cart, checkout, orders, saved items, compare, sign-in, account and store manager show it in place of the page, other pages as a message |
| Down | 'Something went wrong. Reload the page to continue. Your cart is saved.' |
| Saved state refused | The store starts fresh and says: 'We could not read what was saved on this device, so the store starts fresh.' |
| A part of the saved state refused | The rest is there, and the store says: 'We could not read a part of what was saved on this device. The rest is here.' |
| Deleted in another tab | The store in this tab is empty too |
| Storage refused | No message. The store works until the tab closes, and writes nothing over what it cannot read |

One call of the engine waits, then gets an answer, a refusal with one sentence, or after 15 seconds 'That took too long. Try again.' A late answer is dropped.

## The search panel

File: `web/src/parts/SearchField.vue`.

| State | What leads there | The visitor sees |
| --- | --- | --- |
| Closed | Escape, focus leaves, a choice, less than two letters | The field only |
| Open | Two letters or more, and there are suggestions | Searches, categories and products |
| Corrected | The engine repaired a word | 'Showing results for' above the list |
| One chosen | Arrow keys or the pointer | The line is marked. Enter opens it |

An answer for older text is dropped. When the engine fails, the panel shows nothing and says nothing.

## The 3D view

Files: `web/src/product/ModelView.vue`, `web/src/pages/ProductPage.vue`.

```mermaid
stateDiagram-v2
  [*] --> loading: the visitor presses 3D
  loading --> ready: the model is there
  loading --> failed: the viewer or the file does not load
  failed --> loading: Try again
```

| State | The visitor sees |
| --- | --- |
| Loading | The photo and a bar of progress |
| Ready | The model with measuring rods |
| Failed | 'The 3D view didn't load.' and 'Try again' |

A colour without a model has no '3D' button. A change to such a colour goes back to the photo.

## A photo in the large view

Files: `web/src/pages/ProductPage.vue`, `web/src/product/Stage.vue`, `web/src/product/LifeSize.vue`.

| State | What leads there | The visitor sees |
| --- | --- | --- |
| Photo | The start, 'Photo', a small picture | One photo. The main photo has rods or a scale bar |
| Next to | 'Next to…' | The product beside a thing of known size |
| 3D | '3D' | See above |
| Real size, measuring | 'Real size' on a screen that is not measured | A bank card outline, a slider, 'It matches' |
| Real size | 'It matches', or a screen measured before | The product at its true size |

A change of colour or size shows the first photo again. 'Real size' is there only for products up to 45 cm. A photo that does not load has no state of its own: the browser shows its alternative text.

## The checkout form

Files: `web/src/pages/CheckoutPage.vue`, `web/src/cart/AddressFields.vue`.

| State | What leads there | The visitor sees |
| --- | --- | --- |
| Waiting | The engine is not ready | The form with an empty summary. The button is off |
| Empty | No line can be bought | 'Your cart is empty' |
| Less than asked | A thing in the cart is sold out, or there are fewer than asked for | One sentence for each such thing, under the list |
| Filling | The start | The fields. A wrong field says so after the visitor leaves it |
| Stopped | 'Place demo order' with a wrong field | All problems, with the focus on the first one |
| Busy | All fields are right | 'One moment'. The button is off |
| Refused | The engine says no | One sentence by the sum. Then filling again |
| Placed | The engine accepts | The order page with 'Thank you' |

## Who is signed in

Files: `web/src/shop/account.ts`, `web/src/shop/prefs.ts`. The sign-in is a demo ([decision 0014](adr/0014-demo-sign-in.md)).

```mermaid
stateDiagram-v2
  state "signed in" as account
  [*] --> guest
  guest --> account: a new account, or the right password
  account --> guest: 'Sign out'
```

| State | The visitor sees |
| --- | --- |
| Guest | 'Sign in' in the header, and the orders that belong to no account |
| Signed in | The user name in the header, and the orders of the account |

- A new account takes over the orders of the guest.
- The store manager has a second sign-in of this kind. It does not change who shops.
- Both last until 'Sign out' or 'Delete everything', and all tabs follow.

## The sign-in form

Files: `web/src/parts/SignIn.vue`, `web/src/pages/SignInPage.vue`, `web/src/pages/ManagerPage.vue`.

| State | What leads there | The visitor sees |
| --- | --- | --- |
| Waiting | The scripts do not run yet | On `/sign-in` the form with the button off. On `/manager` only the head of the page |
| New account | This browser has no account, or 'I am new here' | 'Create account' and '8 characters or more.' |
| Known account | This browser has an account, or 'I have an account' | 'Sign in' |
| Manager | The page `/manager` | 'Sign in', without the choice of a new account |
| Busy | The button | 'One moment'. The button is off |
| Stopped | An empty field, a name that is taken or unknown, or a password that is short or wrong | One sentence under each such field, with the focus on the first one. A wrong login of the manager gets one sentence for both fields: 'Wrong credentials' |
| Done | Everything is right | 'You are signed in as' and the name. A shopper is back on the page before, the manager sees the desk |

## The review form

File: `web/src/product/Reviews.vue`.

| State | What leads there | The visitor sees |
| --- | --- | --- |
| Closed | The start | 'Write a review' |
| Open | The button | Stars, size, title, text and name |
| Stopped | No stars, or no text | 'Choose a star rating.' or 'Write one or two sentences.' |
| Refused | The engine says no | A message. The form stays open |
| Posted | The engine accepts | The review of the visitor first, with 'Delete my review' |

'Delete my review' leads back to closed. A visitor has at most one review for each product.
