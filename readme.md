# E-commerce Shopping Cart #

## description ##
This is an application for cart for online-shopping website. 
Users can register/login/browse items/search items/browse-add-del-update items in cart/update personal profile; admin can browse-add-del-update items/browse-add-del-update users

## technical stack ##
 1. Frontend
    - react.js(useState,useEffect): used for one-page-like website implementation, useState to memorize state of page, like: login/register/main page/cart or so. useEffect for re-rendering with change of state or change of cart(data), and communication with backend(using fetch)
    - Cookie and JWT token: provided certification for login token, storage token locally, authorizes login state and privileges of users/admin
 2. Backend
    - Redis: high performance temporary storage for login token
    - SQLite3: long-term storage for data(user/item), execute search and link.
    - Hasing: secure users' password and provide certification to JWT
    - pydantic: provide basemodel
    - fastapi: handle http requests to backend

## folders ##
    /frontend: store frontend code
        /src: Major src code
            /components: for search bar html and js codes
            /styles: css config
            /pages: html code&js code for sub-pages
    /backend: store backend code
        /main.py: backend app
        /cart.db: SQLite file

## test admin account ##
username: admin
passwd: admin123
