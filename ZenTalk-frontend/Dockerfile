FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY auth-frontend /usr/share/nginx/html/auth-frontend
COPY app /usr/share/nginx/html/app
COPY shared /usr/share/nginx/html/shared
