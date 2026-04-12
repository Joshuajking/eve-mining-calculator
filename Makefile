SHELL := /bin/bash

NVM_DIR ?= $(HOME)/.nvm
NVM_SH := $(NVM_DIR)/nvm.sh

.PHONY: lint build test dev start preview docker-up docker-down docker-logs check-node

run-with-node = source "$(NVM_SH)" && nvm use >/dev/null && $(1)

check-node:
	@test -s "$(NVM_SH)" || { echo "nvm is required at $(NVM_SH). Run: . \"$(NVM_SH)\" && nvm install"; exit 1; }
	@source "$(NVM_SH)" && nvm use >/dev/null

lint: check-node
	@$(call run-with-node,npm run lint)

build: check-node
	@$(call run-with-node,npm run build)

test: check-node
	@$(call run-with-node,npm test)

dev: check-node
	@$(call run-with-node,npm run dev)

start: check-node
	@$(call run-with-node,npm run start)

preview: check-node
	@$(call run-with-node,npm run preview -- --host 0.0.0.0 --port 4173)

docker-up:
	sg docker -c 'docker compose up --build -d'

docker-down:
	sg docker -c 'docker compose down'

docker-logs:
	sg docker -c 'docker compose logs -f'
