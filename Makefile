# Makefile for Spatial Recommender
# Usage: make <target>

.PHONY: help install dev build test lint clean docker-up docker-down docker-logs supabase-migrate supabase-seed

# Default target
help:
	@echo "Spatial Recommender - Development Commands"
	@echo ""
	@echo "Frontend (Next.js):"
	@echo "  make install-web       - Install frontend dependencies"
	@echo "  make dev-web           - Start frontend dev server"
	@echo "  make build-web         - Build frontend for production"
	@echo "  make test-web          - Run frontend tests"
	@echo "  make lint-web          - Lint frontend code"
	@echo ""
	@echo "Backend (FastAPI):"
	@echo "  make install-api       - Install backend dependencies"
	@echo "  make dev-api           - Start backend dev server"
	@echo "  make test-api          - Run backend tests"
	@echo "  make lint-api          - Lint backend code"
	@echo ""
	@echo "Docker:"
	@echo "  make docker-up         - Start all services with Docker Compose"
	@echo "  make docker-down       - Stop all services"
	@echo "  make docker-logs       - View Docker logs"
	@echo "  make docker-build      - Build Docker images"
	@echo ""
	@echo "Database (Supabase):"
	@echo "  make supabase-migrate  - Run Supabase migrations"
	@echo "  make supabase-seed     - Seed Supabase with sample data"
	@echo "  make supabase-reset    - Reset Supabase (migrate + seed)"
	@echo ""
	@echo "Precomputation:"
	@echo "  make precompute-city CITY=bandung - Precompute H3 grid for city"
	@echo ""
	@echo "Utilities:"
	@echo "  make clean             - Clean build artifacts"
	@echo "  make format            - Format all code (Black, Prettier)"

# ============================================
# FRONTEND COMMANDS
# ============================================

install-web:
	cd apps/web && npm ci

dev-web:
	cd apps/web && npm run dev

build-web:
	cd apps/web && npm run build

test-web:
	cd apps/web && npm run test

lint-web:
	cd apps/web && npm run lint

type-check-web:
	cd apps/web && npm run type-check

# ============================================
# BACKEND COMMANDS
# ============================================

install-api:
	cd apps/scoring-api && python -m venv venv && . venv/bin/activate && pip install -r requirements.txt

dev-api:
	cd apps/scoring-api && . venv/bin/activate && uvicorn main:app --reload --port 8000

test-api:
	cd apps/scoring-api && . venv/bin/activate && pytest --cov=. --cov-report=term-missing

lint-api:
	cd apps/scoring-api && . venv/bin/activate && ruff check . && black --check . && isort --check-only . && mypy .

format-api:
	cd apps/scoring-api && . venv/bin/activate && black . && isort .

# ============================================
# DOCKER COMMANDS
# ============================================

docker-up:
	docker-compose up -d

docker-down:
	docker-compose down

docker-logs:
	docker-compose logs -f

docker-build:
	docker-compose build

docker-restart:
	docker-compose restart

docker-ps:
	docker-compose ps

# ============================================
# SUPABASE COMMANDS
# ============================================

# Requires Supabase CLI: npm install -g supabase
supabase-migrate:
	supabase db push --file supabase/migrations/001_initial_schema.sql
	supabase db push --file supabase/migrations/002_h3_grid.sql
	supabase db push --file supabase/migrations/003_rls_policies.sql

supabase-seed:
	supabase db seed --file supabase/seed.sql

supabase-reset:
	supabase db reset --file supabase/seed.sql

supabase-status:
	supabase status

supabase-logs:
	supabase logs -f

# ============================================
# PRECOMPUTATION
# ============================================

precompute-city:
	@if [ -z "$(CITY)" ]; then echo "Usage: make precompute-city CITY=bandung"; exit 1; fi
	cd apps/scoring-api && . venv/bin/activate && python -c "
import asyncio
import sys
sys.path.insert(0, '.')
from scorer import precompute_city_grid
result = asyncio.run(precompute_city_grid('$(CITY)', 8))
print(f'Computed {len(result[\"cells\"])} cells for $(CITY)')
"

precompute-all:
	@for city in bandung jakarta surabaya medan yogyakarta; do \
		echo "Precomputing $$city..."; \
		$(MAKE) precompute-city CITY=$$city; \
	done

# ============================================
# UTILITIES
# ============================================

clean:
	rm -rf apps/web/.next apps/web/node_modules apps/web/coverage
	rm -rf apps/scoring-api/__pycache__ apps/scoring-api/.pytest_cache apps/scoring-api/venv
	rm -rf apps/scoring-api/*.pyc apps/scoring-api/**/*.pyc
	docker-compose down -v 2>/dev/null || true

format:
	cd apps/web && npx prettier --write .
	cd apps/scoring-api && . venv/bin/activate && black . && isort .

# Install all dependencies
install: install-web install-api

# Run all tests
test: test-web test-api

# Run all linting
lint: lint-web lint-api

# Development: start both frontend and backend
dev:
	@echo "Starting frontend and backend..."
	@echo "Frontend: http://localhost:3000"
	@echo "Backend API: http://localhost:8000"
	@echo "API Docs: http://localhost:8000/docs"
	@echo ""
	@$(MAKE) -j2 dev-web dev-api

# Production build
build: build-web
	cd apps/scoring-api && docker build -t spatial-recommender-api:latest .

# Full CI pipeline locally
ci: lint test build