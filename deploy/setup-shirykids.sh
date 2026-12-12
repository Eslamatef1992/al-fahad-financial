#!/usr/bin/env bash
# One-shot installer for a fresh Ubuntu/Debian VPS (run as root).
#   ERP dashboard : https://erp.shirykidscompany.com
#   Backend API   : https://back.shirykidscompany.com
#   POS sign-in   : https://pos.shirykidscompany.com
#
# Usage:
#   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='StrongPass123' bash setup-shirykids.sh
# Optional: COMPANY_NAME="Shiry Kids Company" CURRENCY=KWD REPO=https://github.com/Eslamatef1992/al-fahad-financial.git
set -euo pipefail

DOMAIN="shirykidscompany.com"
ERP_HOST="erp.${DOMAIN}"; API_HOST="back.${DOMAIN}"; POS_HOST="pos.${DOMAIN}"
APP_DIR="/var/www/naqdix"
REPO="${REPO:-https://github.com/Eslamatef1992/al-fahad-financial.git}"
COMPANY_NAME="${COMPANY_NAME:-Shiry Kids Company}"
CURRENCY="${CURRENCY:-KWD}"
: "${ADMIN_EMAIL:?Set ADMIN_EMAIL}"; : "${ADMIN_PASSWORD:?Set ADMIN_PASSWORD (min 8 chars)}"
API_PORT=5100   # unusual port so it never clashes with other apps on this server

echo "==> 0/8 Checking what already runs on this server"
LISTEN80="$(ss -ltnp 2>/dev/null | awk '$4 ~ /:80$/ {print $NF}' | head -1 || true)"
echo "   port 80 listener: ${LISTEN80:-none}"
if echo "$LISTEN80" | grep -qiE 'apache|httpd'; then
  echo "Apache is serving this server. This script uses nginx; stop here and ask for the Apache version of the setup."; exit 2
fi
if [ -d /etc/nginx/sites-enabled ]; then echo "   existing nginx sites (left untouched):"; ls /etc/nginx/sites-enabled | sed 's/^/     /'; fi

echo "==> 1/8 Packages (existing nginx/node/postgres are reused, never replaced)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git nginx postgresql postgresql-contrib postgresql-client certbot python3-certbot-nginx rsync openssl ca-certificates
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
command -v pm2 >/dev/null || npm install -g pm2

echo "==> 2/8 Database"
DB_NAME="naqdix_shiry"; DB_USER="naqdix_shiry"
ENV_FILE="${APP_DIR}/backend/.env"
if [ -f "$ENV_FILE" ] && grep -q '^DB_PASSWORD=' "$ENV_FILE"; then
  DB_PASS="$(grep '^DB_PASSWORD=' "$ENV_FILE" | cut -d= -f2-)"
else
  DB_PASS="$(openssl rand -hex 16)"
fi
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
  sudo -u postgres psql -c "CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASS}';"
else
  sudo -u postgres psql -c "ALTER ROLE ${DB_USER} PASSWORD '${DB_PASS}';"
fi
sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || sudo -u postgres createdb -O "${DB_USER}" "${DB_NAME}"

echo "==> 3/8 Code"
mkdir -p /var/www
if [ -d "${APP_DIR}/.git" ]; then git -C "$APP_DIR" pull --no-rebase --no-edit origin main; else git clone "$REPO" "$APP_DIR"; fi
cd "$APP_DIR"
# The repo keeps the app in a sub-folder in some layouts; detect it.
[ -d "$APP_DIR/backend" ] || { echo "backend/ not found in $APP_DIR"; exit 1; }

echo "==> 4/8 Backend config + install"
JWT_SECRET="$(grep '^JWT_SECRET=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"; JWT_SECRET="${JWT_SECRET:-$(openssl rand -hex 32)}"
cat > "$ENV_FILE" <<EOF
PORT=${API_PORT}
NODE_ENV=production
DB_HOST=localhost
DB_PORT=5432
DB_NAME=${DB_NAME}
DB_USER=${DB_USER}
DB_PASSWORD=${DB_PASS}
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRES_IN=8h
CLIENT_URL=https://${ERP_HOST}
POS_URL=https://${POS_HOST}
EOF
chmod 600 "$ENV_FILE"
cd "$APP_DIR/backend"
npm install --omit=dev
npm run db:init -- --company "$COMPANY_NAME" --email "$ADMIN_EMAIL" --password "$ADMIN_PASSWORD" --currency "$CURRENCY" --name "Administrator"
pm2 delete naqdix-api >/dev/null 2>&1 || true
pm2 start src/server.js --name naqdix-api
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

echo "==> 5/8 Frontend build"
cd "$APP_DIR/frontend"
echo "VITE_API_URL=https://${API_HOST}/api" > .env.production
npm install
npm run build

echo "==> 6/8 nginx"
cat > /etc/nginx/sites-available/naqdix-api <<EOF
server {
    listen 80;
    server_name ${API_HOST};
    client_max_body_size 2g;
    proxy_read_timeout 600s;
    location / {
        proxy_pass http://127.0.0.1:${API_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
cat > /etc/nginx/sites-available/naqdix-web <<EOF
server {
    listen 80;
    server_name ${ERP_HOST} ${POS_HOST};
    root ${APP_DIR}/frontend/dist;
    index index.html;
    location / { try_files \$uri \$uri/ /index.html; }
    location ~* \.(js|css|png|jpg|jpeg|svg|ico|woff2?)\$ { expires 7d; add_header Cache-Control "public"; }
}
EOF
ln -sf /etc/nginx/sites-available/naqdix-api /etc/nginx/sites-enabled/naqdix-api
ln -sf /etc/nginx/sites-available/naqdix-web /etc/nginx/sites-enabled/naqdix-web
nginx -t && systemctl reload nginx

echo "==> 7/8 Firewall (only if ufw is active)"
if command -v ufw >/dev/null && ufw status | grep -q active; then ufw allow 'Nginx Full' >/dev/null || true; fi

echo "==> 8/8 HTTPS (needs DNS A records pointing to this server)"
SERVER_IP="$(curl -s https://api.ipify.org || true)"
ok=1
for h in "$ERP_HOST" "$API_HOST" "$POS_HOST"; do
  ip="$(getent hosts "$h" | awk '{print $1}' | head -1 || true)"
  if [ "$ip" != "$SERVER_IP" ]; then echo "   DNS for $h -> '${ip:-none}' (this server is $SERVER_IP)"; ok=0; fi
done
if [ "$ok" = 1 ]; then
  certbot --nginx --non-interactive --agree-tos --register-unsafely-without-email --redirect -d "$ERP_HOST" -d "$POS_HOST" -d "$API_HOST"
  echo "HTTPS enabled."
else
  echo "DNS is not ready yet. When it is, run:"
  echo "  certbot --nginx -d ${ERP_HOST} -d ${POS_HOST} -d ${API_HOST}"
fi

echo
echo "DONE.  ERP: https://${ERP_HOST}   API: https://${API_HOST}   POS: https://${POS_HOST}"
echo "Sign in with ${ADMIN_EMAIL}"
