# 0014: A demo sign-in that lives in the browser

Status: accepted, 2026-12-25. Changed on the same day: the page no longer shows the login of the store manager.

## Context

The first version of this project had accounts for shoppers and a sign-in for its admin. The C++ server checked them and kept the passwords as plain text in a file. The store lost both when it moved into the browser ([0001](0001-engine-in-the-browser.md)). A visitor should be able to see the two sides of a shop again, for show. A real sign-in needs a server and a database, and makes the site responsible for the passwords of real people.

## Decision

- An account is a user name, a code made from the password and the numbers of its orders. It lives in localStorage (`web/src/shop/account.ts`).
- A guest can still buy. A new account takes over what the guest ordered before.
- The account decides which orders the pages show. The cart, saved items, the comparison, reviews and the address belong to the browser, as before.
- The store manager has one login. The page does not show it, and a wrong one gets 'Wrong credentials', without a word about which part is wrong. The code holds only what PBKDF2 makes of the user name and the password together.
- The manager and a shopper can be signed in at the same time, so one visitor can place an order and pack it.
- The engine does not know about accounts. It keeps all orders of the browser in one list.
- The password is not kept. The browser keeps the result of PBKDF2 with SHA-256, 600,000 rounds and a random salt for each account.
- The page says that the account is a demo, and asks for a password that is used nowhere else.

## Consequences

- The sign-in protects nothing. Anyone who can use the browser can read or change what it keeps.
- An account does not work in another browser, and nobody can reset its password.
- 'Delete everything' on the account page deletes the accounts too.
- A person who does not sign out leaves their orders open to the next person at the computer. The same is true for a guest.
- A real shop needs a server that checks each request. This code does not help with that part.
