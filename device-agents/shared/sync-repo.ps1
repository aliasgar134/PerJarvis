<#
.SYNOPSIS
  PDX multi-pusher repo sync check (Session 2). READ-ONLY fetch + report.
  Run this before any push. It never merges, rebases, or pushes for you.

.DESCRIPTION
  Three writers push to PerJarvis over time:
    - Session 2 (this PC): branch session2/device-agents (device agents)
    - Session 1 (other PC): backend/dashboard (expected on main)
    - Jarvis-coding AI: unknown branch(es), pushes many times
  This script fetches origin, then reports: new commits per branch,
  where session2/device-agents diverges, and conflicts Session 1/Jarvis
  changes may cause for the agent (API_CONTRACT.md ratified? agent.py
  needs adapting?). Integration (rebase/merge) is a deliberate, reviewed
  step afterwards — never force-push main.

.EXAMPLE
  powershell -File .\device-agents\shared\sync-repo.ps1
#>
$ErrorActionPreference = "Continue"
$Repo = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)  # device-agents/shared -> repo root (if run from repo)
if (-not (Test-Path "$Repo\.git")) {
    # Fallback: when run from the staging folder, use the PerJarvis clone.
    $Repo = "C:\Users\HP\Documents\Default Project\PerJarvis"
}
Write-Output "Repo: $Repo"
git -C $Repo fetch --prune origin 2>&1
Write-Output ""
Write-Output "=== Remote branches ==="
git -C $Repo branch -a
Write-Output ""
Write-Output "=== origin/main recent commits ==="
git -C $Repo log --oneline -8 origin/main 2>&1
Write-Output ""
Write-Output "=== session2/device-agents vs origin/main ==="
git -C $Repo log --oneline origin/main..session2/device-agents 2>&1
Write-Output "--- behind origin/main by: ---"
git -C $Repo rev-list --count session2/device-agents..origin/main 2>&1
Write-Output ""
Write-Output "=== Contract check ==="
foreach ($f in @("API_CONTRACT.md", "PROJECT_SCOPE.md", "ARCHITECTURE.md", "DATABASE_SCHEMA.md", "SECURITY.md")) {
    $onRemote = git -C $Repo ls-tree -r --name-only origin/main 2>$null | Select-String $f
    Write-Output ("{0,-22} on origin/main: {1}" -f $f, [bool]$onRemote)
}
Write-Output ""
Write-Output "Next integration step (manual, reviewed):"
Write-Output "  git checkout session2/device-agents"
Write-Output "  git rebase origin/main   (resolve conflicts; adapt agent.py to ratified API_CONTRACT.md)"
Write-Output "  then push ONLY after explicit instruction. Never force-push main."
