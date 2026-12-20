FROM nginxinc/nginx-unprivileged:stable-alpine

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/ /usr/share/nginx/html/

EXPOSE 8080
