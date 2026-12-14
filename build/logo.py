"""Relay aus dem Entwurf übernehmen oder die eingecheckten Build-Icons verwenden."""
from pathlib import Path
from shutil import copyfile
from PIL import Image

root = Path(__file__).resolve().parents[1]
quelle = root / 'entwuerfe/logo-astra/Relay'
if quelle.is_dir():
    for endung in ('png', 'ico'):
        copyfile(quelle / f'EverThink.{endung}', root / f'build/icon.{endung}')

with Image.open(root / 'build/icon.ico') as icon:
    for size in (16, 24, 32, 48, 64, 128, 256):
        if (size, size) not in icon.ico.sizes():
            raise ValueError(f'Fehlende Icongröße {size}')
    icon.ico.getimage((128, 128)).save(root / 'renderer/logo.png')
    icon.ico.getimage((64, 64)).save(root / 'renderer/ikons/glowline.png')
