param([switch]$Semantic)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
$venv = Join-Path $env:LOCALAPPDATA "RajmotiStudio\GenesisVision\venv"
if (!(Test-Path (Join-Path $venv "Scripts\python.exe"))) {
  & py -3.12 -m venv $venv
  if ($LASTEXITCODE -ne 0) { throw "Install 64-bit Python 3.12 first." }
}
$python = Join-Path $venv "Scripts\python.exe"
& $python -m pip install -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "Core dependency install failed" }
& $python -m unittest discover -s . -p "test_*.py"
if ($LASTEXITCODE -ne 0) { throw "Core tests failed" }
if ($Semantic) {
  & $python -m pip install torch==2.11.0 torchvision==0.26.0 --index-url https://download.pytorch.org/whl/cpu
  if ($LASTEXITCODE -ne 0) { throw "CPU Torch installation failed" }
  & $python -m pip install -r requirements-semantic.txt
  if ($LASTEXITCODE -ne 0) { throw "Optional semantic dependencies failed" }
  & $python model_setup.py --download --smoke
  if ($LASTEXITCODE -ne 0) { throw "Model verification or smoke test failed" }
}
Write-Host "Python: $python"
Write-Host "Core tests passed. See docs/GENESIS_VISION_WORKER.md for usage."
