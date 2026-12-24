# content.opboreal.ca: the public, read-only files Op BOREAL nodes download
# (release file, AI model list, catalog, Op BOREAL's own packs; later the Canadian map listing).
# Added by Op BOREAL. Build with the repository root as the context:
#   docker build -f services/content-site/Dockerfile -t boreal/content-site .
# In Coolify: Dockerfile build pack, base directory "/", Dockerfile location
# "/services/content-site/Dockerfile", port 80. Steps: README.md beside this file.
FROM nginx:1.27-alpine
COPY services/content-site/nginx.conf /etc/nginx/conf.d/default.conf
COPY catalog/ /usr/share/nginx/html/catalog/
# Pack files come from a server folder mounted here (README.md, "Pack files").
RUN mkdir -p /srv/packs/zim /srv/packs/places
EXPOSE 80
