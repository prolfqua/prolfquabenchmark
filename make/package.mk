# Build the documentation site with altdoc instead of pkgdown.
SITE_CMD := Rscript -e "altdoc::render_docs(freeze = FALSE)"

INSTALL_BUILD_TARGET = build-install

.PHONY: build-install benchmark benchmark-dry score-history sync-web check-web test-web serve-web build-web

build-install: document
	Rscript -e "devtools::build(vignettes = FALSE)"

# The benchmark pipeline (workflow/Snakefile, config/config.yaml) uses the installed packages: run `make install`
# first. Python dependencies (snakemake) come from the uv environment of pyproject.toml.
SNAKEMAKE = uv run snakemake -s workflow/Snakefile --configfile config/config.yaml
J ?= 4

benchmark:
	$(SNAKEMAKE) -j $(J)

benchmark-dry:
	$(SNAKEMAKE) -n

score-history:
	$(SNAKEMAKE) -j $(J) score_history $(if $(REPLACE),--forcerun score_history --config replace=true)

# The viewer (viewer/, TypeScript): reads the tables of rule viewer_tables in results/viewer/data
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

help-package:
	@echo ""
	@echo "Package-specific:"
	@echo "  make install builds without vignettes"
	@echo "  make benchmark [J=4]         - run the benchmark pipeline: inst/extdata/benchmark_*.tsv, viewer tables"
	@echo "  make benchmark-dry           - list the jobs the pipeline would run"
	@echo "  make score-history           - append scores and step timings of the installed prolfqua to"
	@echo "                                 inst/extdata/score_history.tsv"
	@echo "  make score-history REPLACE=1 - same, replacing the rows of a version already in the history"
	@echo "  make sync-web                - install the viewer's locked npm dependencies"
	@echo "  make test-web                - type-check and test the viewer"
	@echo "  make serve-web               - serve the viewer on the tables of results/viewer/data"
	@echo "  make build-web               - build the viewer with its tables into viewer/dist"
