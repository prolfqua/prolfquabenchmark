# prolfquabenchmark: the benchmark pipeline (workflow/Snakefile, config/config.yaml) and its TypeScript viewer
# (viewer/). The pipeline's R scripts use the installed packages declared in DESCRIPTION; Python dependencies
# (snakemake, polars) come from the uv environment of pyproject.toml; the viewer's from viewer/package-lock.json.

SNAKEMAKE = uv run snakemake -s workflow/Snakefile --configfile config/config.yaml
J ?= 4

.PHONY: help hooks benchmark benchmark-dry score-history sync-web check-web test-web serve-web build-web lint format

help:
	@echo "make benchmark [J=4]         - run the pipeline: prepare, fit, simulations, the viewer's tables"
	@echo "make benchmark-dry           - list the jobs the pipeline would run"
	@echo "make score-history           - append the scores and step timings of the installed prolfqua to"
	@echo "                               tables/score_history.tsv (REPLACE=1 replaces a version's rows)"
	@echo "make sync-web                - install the viewer's locked npm dependencies"
	@echo "make test-web                - type-check and test the viewer"
	@echo "make serve-web               - serve the viewer on the tables of results/viewer/data"
	@echo "make build-web               - build the viewer with its tables into viewer/dist"
	@echo "make lint                    - lintr on the workflow scripts"
	@echo "make format                  - Air on the workflow scripts"
	@echo "make hooks                   - use the repository's git hooks (.githooks)"

hooks:
	git config core.hooksPath .githooks

benchmark:
	$(SNAKEMAKE) -j $(J)

benchmark-dry:
	$(SNAKEMAKE) -n

# scores with the viewer's code (viewer/src/scoring), run by Node: make sync-web first
score-history:
	$(SNAKEMAKE) -j $(J) score_history $(if $(REPLACE),--forcerun score_history --config replace=true)

sync-web:
	npm --prefix viewer ci

check-web:
	npm --prefix viewer run check

test-web: check-web
	npm --prefix viewer test

serve-web:
	npm --prefix viewer run dev

build-web:
	npm --prefix viewer run build

lint:
	Rscript -e "lints <- lintr::lint_dir('workflow'); print(lints); if (length(lints) > 0L) quit(status = 1L)"

format:
	air format workflow
