#!/bin/bash
# bash tests/retour.sh <commit> : prépare un commit qui remet le site dans l'état de <commit>. Les pages sont refaites avec la date du jour,
# sinon les téléphones refuseraient une version plus ancienne que la leur. Les robots et les tests restent ceux d'aujourd'hui.
set -e
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo 'des modifications sont en cours'; exit 1; }
ici=$(git rev-parse HEAD)
git read-tree -u --reset "$1"
git rm -rqf --ignore-unmatch .github tests
git checkout -q "$ici" -- .github tests
node build.js
git add -A -- ':!node_modules'
git -c user.name='Retour arrière' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' commit -q -m "Retour à la version ${1:0:7}"
