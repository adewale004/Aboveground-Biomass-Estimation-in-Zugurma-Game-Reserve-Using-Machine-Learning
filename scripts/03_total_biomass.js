var aoi = ee.FeatureCollection("users/adewaleolayemi004/Zugurma");
// Defining path to Asset
var exportPath = 'projects/earth-engine-project-434719/assets/AGB/';

var gridScale = 100;
var gridProjection = ee.Projection('EPSG:3857')
  .atScale(gridScale);

// Importing Predicted Biomass and S2 Composite
var s2Composite = ee.Image(exportPath + 's2_composite');
var predictedImage = ee.Image(exportPath + 'predicted_agbd');

// Accessing Landcover dataset
var worldcover = ee.ImageCollection('ESA/WorldCover/v200').first();

// Aggregate pixels to the same grid as other dataset
// with 'mode' value.
// i.e. The landcover with highest occurrence within the grid
var worldcoverResampled = worldcover
  .reduceResolution({
    reducer: ee.Reducer.mode(),
    maxPixels: 1024
  })
  .reproject({
    crs: gridProjection
});

// Select pixels for the following classes
// | Class Name | Value |
// | Forests    | 10    |
// | Shrubland  | 20    |
// | Grassland  | 30    |
// | Cropland   | 40    |
// | Mangroves  | 95    |

var landCoverMask = worldcoverResampled.eq(10)
    .or(worldcoverResampled.eq(20))
    .or(worldcoverResampled.eq(30))
    .or(worldcoverResampled.eq(40))
    .or(worldcoverResampled.eq(95));

var predictedImageMasked = predictedImage
  .updateMask(landCoverMask);

// ----------------------------------------------------------------------------
// Map visualization
// ----------------------------------------------------------------------------

// Colour range fitted to the predicted values (Mg/ha)
var agbdVis = {
  min: 35,
  max: 70,
  palette: ['#ffffcc', '#d9f0a3', '#addd8e', '#78c679',
            '#41ab5d', '#238443', '#005a32']
};

// Outline of the study area
var outline = ee.Image().byte().paint({
  featureCollection: aoi,
  color: 1,
  width: 2
});

Map.centerObject(aoi);
Map.addLayer(predictedImageMasked.clip(aoi), agbdVis, 'Aboveground Biomass (Mg/ha)');
Map.addLayer(outline, {palette: ['#000000']}, 'Study area');

// Check the actual range, to adjust min and max above if needed
print('AGBD 2nd and 98th percentiles', predictedImageMasked.reduceRegion({
  reducer: ee.Reducer.percentile([2, 98]),
  geometry: aoi,
  scale: gridScale,
  maxPixels: 1e10,
  tileScale: 16
}));

// ----------------------------------------------------------------------------
// Legend
// ----------------------------------------------------------------------------

var legend = ui.Panel({
  style: {position: 'bottom-left', padding: '8px 12px', width: '260px'}
});

legend.add(ui.Label('Aboveground Biomass (Mg/ha)', {
  fontWeight: 'bold',
  fontSize: '14px'
}));

// Colour bar
legend.add(ui.Thumbnail({
  image: ee.Image.pixelLonLat().select('longitude'),
  params: {
    bbox: [0, 0, 1, 0.1],
    dimensions: '220x16',
    format: 'png',
    min: 0,
    max: 1,
    palette: agbdVis.palette
  },
  style: {stretch: 'horizontal', margin: '4px 8px', maxHeight: '24px'}
}));

// Values under the colour bar
legend.add(ui.Panel({
  widgets: [
    ui.Label('\u2264 ' + agbdVis.min, {margin: '0 8px'}),
    ui.Label(String((agbdVis.min + agbdVis.max) / 2),
             {margin: '0 8px', textAlign: 'center', stretch: 'horizontal'}),
    ui.Label('\u2265 ' + agbdVis.max, {margin: '0 8px'})
  ],
  layout: ui.Panel.Layout.flow('horizontal')
}));

Map.add(legend);

// Calculating the Total AGB in the Study Area
var pixelAreaHa = ee.Image.pixelArea().divide(10000);
var predictedAgb = predictedImageMasked.multiply(pixelAreaHa);

var stats = predictedAgb.reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: aoi,
  scale: gridScale,
  maxPixels: 1e10,
  tileScale: 16
});

// Result is a dictionary with key for each band
var totalAgb = stats.getNumber('agbd');

print('Total AGB (Mg)', totalAgb);
