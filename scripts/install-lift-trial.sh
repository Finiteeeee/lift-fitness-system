#!/usr/bin/env bash
set -euo pipefail

cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
for file in lift.jar V1__original_tables.sql seed-actions.sql; do
  test -s "$file"
done
sudo -n true
for command in curl openssl python3 ss; do
  command -v "$command" >/dev/null
done
if [[ -n "$(ss -H -ltn 'sport = :8080')" ]]; then
  echo 'Port 8080 is in use. Inspect its owner before installing Lift.' >&2
  exit 1
fi
java -version
sudo mysql -NBe 'SELECT VERSION()'

if [[ -n "$(sudo mysql -NBe "SHOW DATABASES LIKE 'lift_trial'")" ]] ||
   sudo test -e /etc/lift-trial.env ||
   sudo test -e /etc/systemd/system/lift-trial.service; then
  echo 'Lift trial already exists. Inspect the existing installation before retrying.' >&2
  exit 1
fi

if ! id lift-trial >/dev/null 2>&1; then
  sudo useradd --system --no-create-home --shell /usr/sbin/nologin lift-trial
fi
sudo install -d -m 755 /opt/lift-trial
sudo install -m 644 lift.jar /opt/lift-trial/lift.jar

db_password=$(openssl rand -hex 24)
jwt_secret=$(openssl rand -base64 32)
sudo mysql <<SQL
CREATE DATABASE lift_trial CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'lift_trial'@'127.0.0.1' IDENTIFIED BY '$db_password';
GRANT ALL PRIVILEGES ON lift_trial.* TO 'lift_trial'@'127.0.0.1';
SQL
sudo mysql --default-character-set=utf8mb4 lift_trial < V1__original_tables.sql
sudo mysql --default-character-set=utf8mb4 lift_trial < seed-actions.sql
[[ "$(sudo mysql -NBe 'SELECT COUNT(*) FROM lift_trial.action')" == 12 ]]

sudo install -m 600 /dev/null /etc/lift-trial.env
sudo tee /etc/lift-trial.env >/dev/null <<ENV
DB_URL=jdbc:mysql://127.0.0.1:3306/lift_trial?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&allowPublicKeyRetrieval=true&useSSL=false
SPRING_DATASOURCE_USERNAME=lift_trial
DB_PASSWORD=$db_password
JWT_SECRET=$jwt_secret
FLYWAY_BASELINE_ON_MIGRATE=true
SERVER_ADDRESS=127.0.0.1
SERVER_PORT=8080
ENV
sudo tee /etc/systemd/system/lift-trial.service >/dev/null <<'UNIT'
[Unit]
Description=Lift trial backend
After=network.target mysql.service
Requires=mysql.service

[Service]
User=lift-trial
WorkingDirectory=/opt/lift-trial
EnvironmentFile=/etc/lift-trial.env
ExecStart=/usr/bin/java -Xms128m -Xmx384m -jar /opt/lift-trial/lift.jar
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now lift-trial

for attempt in {1..30}; do
  if curl -fs --max-time 2 http://127.0.0.1:8080/api/action/list |
     python3 -c 'import json, sys; r=json.load(sys.stdin); sys.exit(not (r.get("code") == 200 and len(r["data"]) == 48))' 2>/dev/null; then
    echo 'Lift backend ready: HTTP 200, 48 actions.'
    exit 0
  fi
  sleep 2
done
sudo journalctl -u lift-trial -n 40 --no-pager
exit 1
