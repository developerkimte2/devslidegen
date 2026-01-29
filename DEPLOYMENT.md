# Deployment Guide

This application is containerized with Docker, making it relatively easy to deploy to any server that supports Docker (e.g., a VPS like Ubuntu).

## 1. Prerequisites

- A **VPS (Virtual Private Server)** (AWS EC2, DigitalOcean Droplet, Linode, etc.)
- **Ubuntu 22.04 LTS** (recommended)
- Domain name (optional, but recommended for SSL)

## 2. Server Setup (Ubuntu)

SSH into your server and install Docker & Docker Compose:

```bash
# Update packages
sudo apt update && sudo apt upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Start Docker
sudo systemctl enable docker
sudo systemctl start docker
```

## 3. Deployment

### Option A: Manual Deployment (Clone & Run)

1.  **Clone the repository**:
    ```bash
    git clone <your-repo-url> slidev-gen
    cd slidev-gen
    ```

2.  **Configure Environment**:
    Create a `.env` file if you have specific secrets (though the default setup uses local SQLite).
    ```bash
    cp .env.example .env
    ```

3.  **Start Services**:
    ```bash
    docker compose up -d --build
    ```

4.  **Access**:
    The app will be running on port `3000`. You can access it via `http://<YOUR_SERVER_IP>:3000`.

### Option B: Using Nginx Reverse Proxy (Recommended for Production)

To serve the app on port 80/443 with a domain:

1.  **Install Nginx**:
    ```bash
    sudo apt install nginx -y
    ```

2.  **Configure Nginx**:
    Edit `/etc/nginx/sites-available/slidev-gen`:
    ```nginx
    server {
        listen 80;
        server_name your-domain.com;

        location / {
            proxy_pass http://localhost:3000;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_cache_bypass $http_upgrade;
        }
    }
    ```

3.  **Enable Site & Restart**:
    ```bash
    sudo ln -s /etc/nginx/sites-available/slidev-gen /etc/nginx/sites-enabled/
    sudo nginx -t
    sudo systemctl restart nginx
    ```

4.  **SSL via Certbot (Optional)**:
    ```bash
    sudo apt install certbot python3-certbot-nginx
    sudo certbot --nginx -d your-domain.com
    ```

## 4. Important Considerations

### Data Persistence (SQLite)
The application currently uses **SQLite**. The database file is stored in `./packages/database/prisma/dev.db` (or mapped volume). 
*   **Backup**: Ensure you regularly backup the `packages/database/prisma` directory or the `./data` volume if you configured one.
*   **Scaling**: SQLite is fine for a single instance. If you plan to scale horizontal instances of the `web` container, you should switch to **PostgreSQL**.

### Switching to PostgreSQL (Optional)
1.  Add a `postgres` service to `docker-compose.yml`.
2.  Update `DATABASE_URL` in `.env` and `schema.prisma`.
3.  Rebuild the application.

### Authentication
Currently, the app **does not have user authentication**. Any user with the URL can create and edit projects.
**Do not expose this to the public internet without adding Basic Auth (via Nginx) or implementing an OAuth layer.**
