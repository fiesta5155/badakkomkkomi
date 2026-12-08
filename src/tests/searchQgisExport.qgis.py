"""Optional installed-QGIS regression: python-qgis.bat this_file.py extracted_zip_directory."""
import json
from pathlib import Path
import shutil
import sys
import tempfile
from qgis.core import (QgsApplication, QgsProject, QgsVectorLayer, QgsExpression,
                       QgsExpressionContext, QgsExpressionContextUtils,
                       QgsMapSettings, QgsMapRendererSequentialJob, QgsSvgCache)
from qgis.PyQt.QtCore import QSize

app = QgsApplication([], False)
app.initQgis()
root = Path(sys.argv[1]).resolve()
for path in root.rglob('*.geojson'):
    # Same-basename QML must load when adding the GeoJSON normally.
    layer = QgsVectorLayer(str(path), path.stem, 'ogr')
    assert layer.isValid(), str(path)
    assert layer.renderer().type() == 'RuleRenderer', str(path)
    assert path.with_suffix('.qml').exists()
    assert json.loads(path.read_text(encoding='utf-8'))['features']

with tempfile.TemporaryDirectory(prefix='bada-qgis-relocated-', ignore_cleanup_errors=True) as tmp:
    relocated = Path(tmp) / '다른 PC & 한글 경로'
    shutil.copytree(root, relocated)
    project = QgsProject.instance()
    assert project.read(str(relocated / '수색자료.qgs'))
    layers = list(project.mapLayers().values())
    assert len(layers) == 6, len(layers)
    assert sum(l.featureCount() for l in layers) == 7  # Mixed plan has four features.
    for layer in layers:
        assert layer.isValid(), layer.source()
        assert relocated.as_posix() in layer.source(), layer.source()
        assert layer.crs().authid() == 'EPSG:4326'
        assert layer.renderer().type() == 'RuleRenderer'
        for rule in layer.renderer().rootRule().children():
            expression = QgsExpression(rule.filterExpression())
            assert not expression.hasParserError(), expression.parserErrorString()
            symbol = rule.symbol()
            part = symbol.symbolLayer(0)
            if part.layerType() == 'SimpleFill':
                assert part.fillColor().alpha() == 45
                assert abs(part.strokeWidth() - .5) < 1e-9
            if part.layerType() == 'SimpleLine':
                color = symbol.color().name().lower()
                assert color in ['#e8e5d5', '#ffd600', '#e53935'], color
                assert abs(symbol.width() - (.53 if color == '#e53935' else .5)) < 1e-9
            if part.layerType() == 'SvgMarker':
                assert part.path().startswith('base64:')
                assert not QgsSvgCache().svgContent(part.path(), 30, symbol.color(), symbol.color(), .1, 1).isEmpty()
        if layer.labelsEnabled():
            settings = layer.labeling().settings()
            assert settings.format().size() == 8
            expression = QgsExpression(settings.fieldName)
            context = QgsExpressionContext()
            context.appendScopes(QgsExpressionContextUtils.globalProjectLayerScopes(layer))
            for feature in layer.getFeatures():
                context.setFeature(feature)
                text = expression.evaluate(context)
                assert not expression.hasEvalError(), expression.evalErrorString()
                assert ('101호' in text or 'MOB' in text), text
                if 'MOB' not in text:
                    assert '2026.12.08' in text, text
    settings = QgsMapSettings()
    settings.setLayers(layers)
    settings.setDestinationCrs(project.crs())
    settings.setExtent(project.viewSettings().defaultViewExtent())
    settings.setOutputSize(QSize(800, 600))
    job = QgsMapRendererSequentialJob(settings)
    job.start()
    job.waitForFinished()
    assert not job.renderedImage().isNull()
    assert not job.errors(), [str(settings.extent().toString()),settings.destinationCrs().authid(),*[error.message for error in job.errors()]]
    project.clear()
print('PASS QGIS default QML, relocated QGS, mixed geometries, styles, labels, SVG and render')
