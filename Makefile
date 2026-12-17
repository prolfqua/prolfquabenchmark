# prolfquabenchmark: the benchmark pipeline (workflow/Snakefile, config/config.yaml) and its TypeScript viewer
# (viewer/). The pipeline's R scripts use the installed packages declared in DESCRIPTION; Python dependencies
# (snakemake, polars) come from the uv environment of pyproject.toml; the viewer's from viewer/package-lock.json.

SNAKEMAKE = uv run snakemake -s workflow/Snakefile --configfile config/config.yaml
J ?= 4

.PHONY: help hooks benchmark benchmark-dry score-history sync-web check-web test-web serve-web build-web deploy-web lint format

help:
	@echo "make benchmark [J=4]         - run the pipeline: prepare, fit, simulations, the viewer's tables"
	@echo "make benchmark-dry           - list the jobs the pipeline would run"
	@echo "make score-history           - append the scores and step timings of the installed prolfqua to"
	@echo "                               tables/score_history.tsv (REPLACE=1 replaces a version's rows)"
	@echo "make sync-web                - install the viewer's locked npm dependencies"
	@echo "make test-web                - type-check and test the viewer"
	@echo "make serve-web               - serve the viewer on the tables of results/viewer/data"
	@echo "make build-web               - build the viewer with its tables into viewer/dist"
	@echo "make deploy-web              - build the viewer, publish viewer/dist as the site (gh-pages branch)"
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

# GitHub Pages serves the gh-pages branch. Each deploy replaces it with one parentless commit of viewer/dist, built with
# its own index file, so the branch carries no history of the 50 MB of tables; the message names the source commit.
deploy-web: build-web
	src=$$(git describe --always --dirty) && \
	  export GIT_DIR=$$(git rev-parse --absolute-git-dir) && export GIT_INDEX_FILE=$$GIT_DIR/pages-index && \
	  cd viewer/dist && git read-tree --empty && git --work-tree=. add -A && \
	  commit=$$(git commit-tree $$(git write-tree) -m "Viewer of prolfquabenchmark $$src") && \
	  git push -f origin $$commit:refs/heads/gh-pages

lint:
	Rscript -e "lints <- lintr::lint_dir('workflow'); print(lints); if (length(lints) > 0L) quit(status = 1L)"

format:
	air format workflow
