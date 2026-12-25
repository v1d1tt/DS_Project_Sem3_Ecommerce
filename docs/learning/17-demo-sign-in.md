# Slice 17: demo sign-in

## What the visitor gets

An account with a user name and a password, and a sign-in for the store manager, as in the first version of the project. Both are for show. They live in the browser, no server checks them, and a guest can still buy.

## How it flows

The example is a visitor who orders as a guest, makes the account Sam, signs out and packs the order as the store manager.

1. The checkout calls `keepOrder` in `web/src/shop/account.ts` with the new number, for example Y-10482. Nobody is signed in, so no account gets it.
2. 'Sign in' in the header opens `web/src/pages/SignInPage.vue` with the form `web/src/parts/SignIn.vue`. This browser has no account yet, so the form starts with 'I am new here'.
3. `signUp` looks at the name and the password. Then it makes a random salt and a code from the password.
4. The new account takes all orders that belong to nobody, here Y-10482, and is signed in.
5. `accounts` and `account` in `web/src/shop/prefs.ts` are refs with a copy in localStorage. The other tabs hear of the change through the `storage` event.
6. `myOrders` keeps the orders whose owner is the signed-in name. The pages 'Your orders', 'Order' and 'Account' use this list, so after 'Sign out' Y-10482 is not there.
7. `web/src/pages/ManagerPage.vue` shows the same form with the prop `manager`. `checkManager` makes one code from the user name and the password, and compares it with the code in `MANAGER`. After the sign-in the desk shows all orders, also Y-10482 'from the account Sam'.

The engine did not change. It holds one list of orders for the browser, and the page decides who sees which.

The code of a password. `crypto.subtle` runs PBKDF2 with SHA-256 for 600,000 rounds. At a sign-in the same steps run again with the saved salt, and the two codes must be equal. One try takes 0.04 s on a MacBook and longer on a phone. A person does not notice that, but a program that tries millions of passwords is slowed down by it.

To change the login of the manager, make a new code and put both values into `MANAGER` in `web/src/shop/account.ts`. Write the user name in small letters.

```bash
node -e 'const c = require("node:crypto"), salt = c.randomUUID(); console.log(salt, c.pbkdf2Sync(process.argv.slice(1, 3).join("\n"), salt, 600000, 32, "sha256").toString("base64"))' "user name" "password"
```

## Why this way

| Choice | Other options | Reason |
| --- | --- | --- |
| A demo in the browser | A login service, a server with a database | It shows the two sides of a store. No server holds a real password |
| Web Crypto of the browser | A package for bcrypt or Argon2 | No added script. Every current browser has it |
| The account holds the numbers of its orders | An owner field in each order | No change in the engine and in the saved state of older visitors |
| Two sign-ins at the same time | One user with a role | A visitor can order and pack without signing in again and again |
| The login of the manager as a code in the script | The two words as text | Everything in a page can be read. Text gives the login to everyone who looks; a code has to be guessed first |

## What went wrong

- A new account did not take over the orders of the guest when the visitor was quick. The engine had not read them yet. `signUp` now waits for the shop.
- The message 'You are signed in as the store manager' never showed. The form was gone before it could report, and Vue drops events of a part that is gone. The page now opens the desk itself, after the form has reported.
- A message covered the menu of the manager for five seconds after each click on 'Pack it'. A slow test showed it. Messages on that page now stand below the menu.
- On a phone the manager landed in the middle of the desk after the sign-in. The address stays the same, so the router did not scroll. The page now goes to its top.
- After 'Sign out' of the manager, a person with a keyboard started again at the top of the page. The helper in `web/src/shop/focus.ts` chose a button that was gone too. It now takes only parts that are still on the page.
- The first form of the manager showed its login in a yellow box, with a button that filled it in. So every visitor could run the store. The box is gone, and so is the link to the manager page on the order of a shopper.
- The tests then needed the login, and a public test file would have shown it. `ownManager` in `e2e/shop.ts` puts the code of a test login into the script that the page loads.
- On a phone there was no link to the account page at all. The upper line now has 'Sign in', and 'Help' is in the menu and at the foot of the page.

## Interview questions

**Why hash the password when the sign-in protects nothing?**
People use the same password on several sites. Plain text in localStorage could be read by an extension or by the next person at the computer, and then tried on their email.

**Why a salt?**
Two people with the same password would get the same code, and lists of codes for common passwords exist. A random salt makes each code different, so such a list does not help.

**Why does the manager get 'Wrong credentials' and not the word that is wrong?**
A stranger who learns that a user name is right has to guess only the password. The form of a shopper does say it, because all its accounts belong to the person at this browser.

**Could someone get in without the password?**
Yes. They can write `yardstick:account` in the tools of the browser. A check that runs on the computer of the attacker cannot stop the attacker. Only a server can, because it decides what it sends.

**What would a real sign-in need?**
A server that checks the password, limits the number of tries and sends a session cookie that scripts cannot read. It must also check the owner of an order on every request, and offer a way to reset a password.
