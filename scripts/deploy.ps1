# Updates the cluster to the images CI built for a commit (default: the current one)
param([string]$Tag = (git rev-parse HEAD))

kubectl config use-context k3d-cloudharbor
if ($LASTEXITCODE -ne 0) { exit 1 }

foreach ($app in "server", "client") {
  $image = "ghcr.io/gouravkumar17/cloudharbor-${app}:$Tag"
  Write-Host "Deploying $image"
  kubectl set image -n cloudharbor "deploy/$app" "$app=$image"
  kubectl rollout status -n cloudharbor "deploy/$app" --timeout=120s
  if ($LASTEXITCODE -ne 0) {
    Write-Host "$app failed. Rolling back."
    kubectl rollout undo -n cloudharbor "deploy/$app"
    kubectl rollout status -n cloudharbor "deploy/$app" --timeout=120s
    exit 1
  }
}
Write-Host "Done. Open http://localhost:8090"