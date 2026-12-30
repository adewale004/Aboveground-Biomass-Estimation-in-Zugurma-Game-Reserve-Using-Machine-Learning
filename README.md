# Aboveground Biomass Estimation in Zugurma Game Reserve

Estimating aboveground biomass density (AGBD) for 2023 using Sentinel-2, GEDI and Random Forest regression in Google Earth Engine.

## Overview

Aboveground biomass is the dry weight of living plant material above the soil. About half of it is carbon, so mapping it helps with monitoring vegetation and planning conservation. Zugurma Game Reserve is a sector of Kainji Lake National Park in Niger State, Nigeria.

## Results

**Total aboveground biomass: about 6.98 million Mg** (6,981,440.94 Mg)

### Biomass map

![Aboveground biomass density map](images/biomass_map.png.png)

### Predicted vs. observed biomass

![Predicted vs. observed AGBD](images/regression_plot.png)

| Metric | Value |
| --- | --- |
| R² (fitted line) | 0.81 |
| RMSE | 8.56 Mg/ha |

"Observed" means GEDI L4A biomass values. Both metrics are calculated on the training samples, so accuracy on new locations is likely to be lower.

## Data

| Dataset | Earth Engine ID | Use |
| --- | --- | --- |
| Sentinel-2 surface reflectance (2023) | `COPERNICUS/S2_SR_HARMONIZED` | Spectral bands and indices |
| Cloud Score+ | `GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED` | Cloud masking |
| Copernicus DEM, 30 m | `COPERNICUS/DEM/GLO30` | Elevation and slope |
| GEDI L4A monthly (2023) | `LARSE/GEDI/GEDI04_A_002_MONTHLY` | Reference biomass |
| ESA WorldCover 2021 | `ESA/WorldCover/v200` | Vegetation mask |

## Method

1. **Preprocessing** ([script](scripts/01_preprocessing.js)): mask clouds, build a 2023 median composite, calculate NDVI, EVI, MNDWI, NDBI and BSI, add elevation and slope, and filter GEDI readings by quality, uncertainty and slope.
2. **Regression model** ([script](scripts/02_regression_model.js)): resample all layers to a 100 m grid, train a Random Forest with 50 trees, and predict biomass across the study area.
3. **Total biomass** ([script](scripts/03_total_biomass.js)): keep forest, shrubland, grassland, cropland and mangrove classes, multiply density by cell area, and sum.

## How to run

1. Open the [Earth Engine Code Editor](https://code.earthengine.google.com/).
2. Add your study area boundary as `aoi` in scripts 1 and 2, and replace the `aoi` path in script 3.
3. Change `exportPath` in all three scripts to your own asset folder.
4. Run the scripts in order. Start the export tasks in the **Tasks** tab and wait for them to finish before running the next script.

## Limitations

- The model has not been tested on independent data.
- It tends to overestimate low biomass and underestimate high biomass.
- GEDI values are estimates, not field measurements.

## Next steps

- Validate the model with held-out samples and field plots.
- Repeat the analysis for other years to track change.
