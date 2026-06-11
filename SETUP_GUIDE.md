# Setup Guide: PostgreSQL & PM2 Deployment

This guide helps you set up the Inventory Manager application with PostgreSQL and PM2 for production deployment.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [PostgreSQL Setup](#postgresql-setup)
3. [PM2 Installation](#pm2-installation)
4. [Application Setup](#application-setup)
5. [Deployment](#deployment)
6. [Monitoring & Management](#monitoring--management)

---

## Prerequisites

### System Requirements

- **Node.js**: v16+ (recommended v18 or v20)
- **npm**: v8+
- **PostgreSQL**: v14+ (or Docker)
- **Git**: For version control

### Install Node.js

**Linux (Ubuntu/Debian):**
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

**macOS (Homebrew):**
```bash
brew install node
```

**Windows:**
Download from [nodejs.org](https://nodejs.org/)

---

## PostgreSQL Setup

### Option 1: Using Docker (Recommended for Development)

**Prerequisites:**
- Docker and Docker Compose installed

**Setup:**
```bash
# Navigate to project directory
cd /path/to/InventoryCCN

# Start PostgreSQL with Docker
docker-compose up -d

# Verify the database is running
docker-compose ps

# View logs
docker-compose logs postgres

# Access pgAdmin UI (optional)
# Open http://localhost:5050
# Email: admin@example.com
# Password: admin
```

**Database Details:**
```
Host: localhost
Port: 5432
Username: postgres
Password: postgres
Database: inventory_db
```

### Option 2: Native PostgreSQL Installation

**Linux (Ubuntu/Debian):**
```bash
# Update package manager
sudo apt-get update

# Install PostgreSQL
sudo apt-get install -y postgresql postgresql-contrib postgresql-client

# Start service
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Verify installation
sudo -u postgres psql --version
```

**macOS (Homebrew):**
```bash
# Install PostgreSQL
brew install postgresql@16

# Start service
brew services start postgresql@16

# Verify installation
psql --version
```

**Create Database:**
```bash
# Connect to PostgreSQL
sudo -u postgres psql

# Create database
CREATE DATABASE inventory_db ENCODING UTF8;

# Create user (if needed)
CREATE USER inventory_user WITH PASSWORD 'secure_password';
ALTER ROLE inventory_user SET client_encoding TO 'utf8';
ALTER ROLE inventory_user SET default_transaction_isolation TO 'read committed';
ALTER ROLE inventory_user SET default_transaction_deferrable TO on;
GRANT ALL PRIVILEGES ON DATABASE inventory_db TO inventory_user;

# Exit
\q
```

### Option 3: Automated Setup Script

```bash
# Make script executable
chmod +x scripts/setup-postgres.sh

# Setup with Docker
./scripts/setup-postgres.sh --docker

# OR setup natively
./scripts/setup-postgres.sh --native
```

---

## PM2 Installation

### 1. Install PM2 Globally

```bash
npm install -g pm2
```

### 2. Install Log Rotation Plugin (Optional but Recommended)

```bash
pm2 install pm2-logrotate
```

### 3. Verify Installation

```bash
pm2 --version
```

---

## Application Setup

### 1. Clone and Install Dependencies

```bash
# Clone repository
git clone https://github.com/rhythmchy22-lgtm/InventoryCCN.git
cd InventoryCCN

# Install dependencies
npm ci  # Use npm ci for production (more reliable than npm install)
```

### 2. Configure Environment Variables

```bash
# Copy example .env file
cp .env.example .env

# Edit .env with your PostgreSQL configuration
nano .env

# Essential variables to set:
# DATABASE_URL="postgresql://postgres:postgres@localhost:5432/inventory_db?schema=public"
# NODE_ENV="production"
# PORT="3000"
```

### 3. Setup Prisma

```bash
# Generate Prisma Client
npx prisma generate

# Run migrations
npx prisma migrate deploy

# Seed database (optional)
npx prisma db seed
```

### 4. Build Application

```bash
npm run build
```

---

## Deployment

### Using the Deployment Script

```bash
# Make script executable
chmod +x scripts/deploy.sh

# Full deployment (build + migrate + start)
./scripts/deploy.sh deploy

# Start only
./scripts/deploy.sh start

# View logs
./scripts/deploy.sh logs

# Check status
./scripts/deploy.sh status
```

### Manual PM2 Deployment

```bash
# Start with ecosystem config
pm2 start ecosystem.config.js

# OR start in cluster mode with max instances
pm2 start ecosystem.config.js -i max

# Save process list
pm2 save

# Setup startup script (auto-start on reboot)
pm2 startup
pm2 save
```

---

## Monitoring & Management

### View Application Status

```bash
# List all processes
pm2 list

# Show detailed info
pm2 show inventory-manager

# Monitor in real-time
pm2 monit
```

### View Logs

```bash
# Show recent logs
pm2 logs inventory-manager

# Follow logs in real-time
pm2 logs inventory-manager --lines 100 --follow

# Show only errors
pm2 logs inventory-manager --err

# Clear logs
pm2 flush
```

### Restart & Stop

```bash
# Reload (graceful restart)
pm2 reload inventory-manager

# Restart (hard restart)
pm2 restart inventory-manager

# Stop application
pm2 stop inventory-manager

# Delete from PM2
pm2 delete inventory-manager
```

### Update and Redeploy

```bash
# Pull latest changes
git pull origin main

# Build and migrate
npm run build
npx prisma migrate deploy

# Reload with PM2
pm2 reload ecosystem.config.js --update-env
```

---

## Performance Tuning

### Increase Node.js Heap Memory

Edit `ecosystem.config.js`:
```javascript
node_args: [
  '--max-old-space-size=4096',  // 4GB
  '--enable-source-maps',
],
```

### Database Connection Pooling

Edit `.env`:
```env
DATABASE_POOL_MIN=5
DATABASE_POOL_MAX=20
```

### Enable Clustering

The ecosystem config already uses clustering. To manually set instances:
```bash
pm2 start ecosystem.config.js -i 4  # 4 instances
pm2 start ecosystem.config.js -i max  # Auto-detect CPU cores
```

---

## Troubleshooting

### Database Connection Issues

```bash
# Test PostgreSQL connection
PGPASSWORD=postgres psql -h localhost -U postgres -d inventory_db -c "SELECT version();"

# Check if port 5432 is accessible
netstat -tuln | grep 5432
```

### PM2 Issues

```bash
# Clear PM2 cache
pm2 kill

# Restart daemon
pm2 start ecosystem.config.js

# Show detailed logs
pm2 logs --err
```

### Application Crashes

```bash
# Check error logs
pm2 logs inventory-manager --err

# Check system resources
pm2 monit

# Increase memory limit in ecosystem.config.js
```

### Port Already in Use

```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>

# Or change port in .env
PORT=3001
```

---

## Production Checklist

- [ ] PostgreSQL database is running
- [ ] Database migrations completed
- [ ] `.env` file configured correctly
- [ ] Application builds successfully (`npm run build`)
- [ ] PM2 process is running (`pm2 status`)
- [ ] Application logs are clean (`pm2 logs`)
- [ ] Database backups configured
- [ ] SSL/TLS certificates configured (if needed)
- [ ] Reverse proxy (nginx/Apache) configured
- [ ] Firewall rules configured
- [ ] Monitoring and alerting set up
- [ ] Backup & recovery plan in place

---

## Additional Resources

- [PM2 Documentation](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [Prisma Documentation](https://www.prisma.io/docs/)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)

---

## Support

For issues and questions:
1. Check the logs: `pm2 logs inventory-manager`
2. Review error messages carefully
3. Check database connectivity
4. Ensure all environment variables are set
5. Open an issue on GitHub if needed

