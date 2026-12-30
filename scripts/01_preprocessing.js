/**
 * ============================================================================
 * Aboveground Biomass Density (AGBD) Estimation of Zugurma Sector (Kainji Lake National Park)
 * Using GEDI and Sentinel-2 Data with Machine Learning
 * 
 * Overview:
 * This script prepares independent and dependent data for 
 * modeling Aboveground Biomass Density (AGBD). It processes:
 *  1. Sentinel-2 L2A Surface Reflectance: Cloud Score+ masking, scale factor,
 *     and spectral index calculation (NDVI, MNDWI, NDBI, EVI, BSI).
 *  2. Copernicus GLO-30 DEM: Elevation and topographic slope.
 *  3. GEDI L4A Raster: High-quality biomass observations filtered by quality
 *     flags, relative standard error, and topographic thresholds.
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// 1. Defining study area and selecting time period
// ----------------------------------------------------------------------------
var aoi = ee.FeatureCollection("users/adewaleolayemi004/Zugurma");
Map.centerObject(aoi, 11);

var startDate = ee.Date.fromYMD(2023, 1, 1);
var endDate = startDate.advance(1, 'year');

// ----------------------------------------------------------------------------
// 2. Loading Datasets
// ----------------------------------------------------------------------------

// Sentinel-2 L2A Harmonized Surface Reflectance
var s2 = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED');

// Cloud Score+ for Sentinel-2 QA masking
var csPlus = ee.ImageCollection('GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');

// Copernicus Global 30m Digital Elevation Model (GLO-30)
var glo30 = ee.ImageCollection('COPERNICUS/DEM/GLO30');

// GEDI L4A Gridded Aboveground Biomass Density (Version 2)
var gedi = ee.ImageCollection('LARSE/GEDI/GEDI04_A_002_MONTHLY');

// ----------------------------------------------------------------------------
// 3. Sentinel-2 Preprocessing & Feature Engineering
// ----------------------------------------------------------------------------

// Filter S2 by date and area of interest
var filteredS2 = s2
  .filter(ee.Filter.date(startDate, endDate))
  .filter(ee.Filter.bounds(aoi));

// Retain native projection from a reference 10m band (Red / B4)
var s2Projection = ee.Image(filteredS2.first()).select('B4').projection();

// Use Cloud Score+ cloud mask
var csPlus = ee.ImageCollection(
    'GOOGLE/CLOUD_SCORE_PLUS/V1/S2_HARMONIZED');
var csPlusBands = csPlus.first().bandNames();

//Function to mask pixels with low CS+ QA scores
var maskLowQA = function(image) {
  var clearThreshold = 0.5; // CS+ 'cs' scores >= 0.5 denote clear conditions
  var mask = image.select('cs').gte(clearThreshold);
  return image.updateMask(mask);
};

// Scale surface reflectance values from DN to physical units
var scaleBands = function(image) {
  return image.multiply(0.0001)
    .copyProperties(image, ['system:time_start']);
};

// Calculate spectral vegetation, water, and soil indices
var addIndices = function(image) {
  var ndvi = image.normalizedDifference(['B8', 'B4']).rename('ndvi');
  var mndwi = image.normalizedDifference(['B3', 'B11']).rename('mndwi');
  var ndbi = image.normalizedDifference(['B11', 'B8']).rename('ndbi');

  var evi = image.expression(
    '2.5 * ((NIR - RED) / (NIR + 6 * RED - 7.5 * BLUE + 1))', {
      'NIR': image.select('B8'),
      'RED': image.select('B4'),
      'BLUE': image.select('B2')
    }).rename('evi');

  var bsi = image.expression(
    '((SWIR + RED) - (NIR + BLUE)) / ((SWIR + RED) + (NIR + BLUE))', {
      'SWIR': image.select('B11'),
      'RED': image.select('B4'),
      'NIR': image.select('B8'),
      'BLUE': image.select('B2')
    }).rename('bsi');

  return image.addBands([ndvi, mndwi, ndbi, evi, bsi]);
};

// Link Cloud Score+ bands to each Sentinel-2 image in
// the collection and apply preprocessing pipeline
var filteredS2WithCs = filteredS2.linkCollection(csPlus, csPlusBands);

var s2Processed = filteredS2WithCs
  .map(maskLowQA)
  .select('B.*')
  .map(scaleBands)
  .map(addIndices);

// Generate S2 median cloud-free composite
var s2Composite = s2Processed.median()
  .setDefaultProjection(s2Projection);

// ----------------------------------------------------------------------------
// 4. Preparing GLO-30 Elevation and Slope
// ----------------------------------------------------------------------------

var glo30Filtered = glo30
  .filter(ee.Filter.bounds(aoi))
  .select('DEM');

// Extract projection
var demProj = glo30Filtered.first().select(0).projection();

// Mosaic tiles
var elevation = glo30Filtered.mosaic().rename('dem')
  .setDefaultProjection(demProj);

// Compute the slope and create an image with slope and elevation bands
var slope = ee.Terrain.slope(elevation).rename('slope');
var demBands = elevation.addBands(slope);

// ----------------------------------------------------------------------------
// 5. Preparing GEDI L4A mosaic
// ----------------------------------------------------------------------------

// Function to select highest quality GEDI data
var qualityMask = function(image) {
  return image.updateMask(
    image.select('l4_quality_flag').eq(1)
      .and(image.select('degrade_flag').eq(0))
  );
};

// Function to mask uncertain estimates with
// relative standard error (AGBD_SE / AGBD) > 50%
var errorMask = function(image) {
  var relativeSe = image.select('agbd_se').divide(image.select('agbd'));
  return image.updateMask(relativeSe.lte(0.5));
};

// Function to mask observations on steep slopes (> 30 deg)
var slopeMask = function(image) {
  return image.updateMask(slope.lt(30));
};

var gediFiltered = gedi
  .filter(ee.Filter.date(startDate, endDate))
  .filter(ee.Filter.bounds(aoi));

var gediProjection = ee.Image(gediFiltered.first())
  .select('agbd').projection();

var gediProcessed = gediFiltered
  .map(qualityMask)
  .map(errorMask)
  .map(slopeMask);

var gediMosaic = gediProcessed.mosaic()
  .select('agbd')
  .setDefaultProjection(gediProjection);

// ----------------------------------------------------------------------------
// 6. Map Visualizations
// ----------------------------------------------------------------------------

// S2 True Color (RGB: B4, B3, B2)
Map.addLayer(s2Composite.clip(aoi), {
  bands: ['B4', 'B3', 'B2'],
  min: 0.0,
  max: 0.3
}, 'Sentinel-2 RGB (True Color)');

// S2 Color Infrared (False Color: B8, B4, B3)
Map.addLayer(s2Composite.clip(aoi), {
  bands: ['B8', 'B4', 'B3'],
  min: 0.0,
  max: 0.4
}, 'Sentinel-2 CIR (False Color)', false);

// Elevation
Map.addLayer(elevation.clip(aoi), {
  min: 100,
  max: 1000,
  palette: ['#006600', '#ffff99', '#996633', '#ffffff']
}, 'Copernicus DEM (Elevation)', false);

// Filtered GEDI Aboveground Biomass Density (Mg/ha)
Map.addLayer(gediMosaic.clip(aoi), {
  min: 0,
  max: 200,
  palette: ['#d73027', '#fc8d59', '#fee08b', '#d9ef8b', '#91cf60', '#1a9850']
}, 'GEDI Biomass Density (Mg/ha)');

// ----------------------------------------------------------------------------
// 7. Asset Exports
// ----------------------------------------------------------------------------

// Asset Folder Path
var exportPath = 'projects/earth-engine-project-434719/assets/AGB/';

// Export S2 spectral bands and indices
Export.image.toAsset({
  image: s2Composite.clip(aoi),
  description: 'S2_Composite_Export',
  assetId: exportPath + 's2_composite',
  region: aoi,
  scale: 10,
  maxPixels: 1e13
});

// Export Elevation & Slope
Export.image.toAsset({
  image: demBands.clip(aoi),
  description: 'DEM_Bands_Export',
  assetId: exportPath + 'dem_bands',
  region: aoi,
  scale: 30,
  maxPixels: 1e13
});

// Export GEDI Biomass
Export.image.toAsset({
  image: gediMosaic.clip(aoi),
  description: 'GEDI_Mosaic_Export',
  assetId: exportPath + 'gedi_mosaics',
  region: aoi,
  scale: 25,
  maxPixels: 1e13
});
