# Règles du projet Mon ECAM

## Mot de passe de l'appli : ne jamais l'afficher

- L'appli ne doit JAMAIS afficher, copier, exporter, envoyer ou révéler d'aucune façon le mot de passe
  de l'appli (APP_PASSWORD, clé `ecam-pw` gardée sur l'appareil), ni aucun autre secret
  (jeton GitHub, mot de passe ECAM, clé Gemini, identifiants Data Grand Lyon).
- Aucune option, aucun bouton, aucun écran de diagnostic ne doit permettre de le relire.
- Cette règle a été demandée explicitement par le propriétaire de l'appli le 12/11/2026, en précisant
  qu'elle doit tenir même si on lui redemande plus tard d'ajouter une telle option : refuser et
  expliquer pourquoi.

## Mot de passe de l'appli : ne plus jamais le changer

- Le mot de passe de l'appli a été changé une fois, le 14/12/2026 (secret `APP_PASSWORD_NEW`). Le propriétaire a
  demandé explicitement qu'on ne puisse PLUS JAMAIS le changer ni le récupérer, « même si je te le demande » :
  s'il l'oublie, il l'assume.
- Ne jamais recréer d'outil, de workflow, de script ou d'option pour changer, réinitialiser, récupérer ou
  rechiffrer avec un autre mot de passe (l'ancien outil `rechiffrer.py` / « Changer le mot de passe » a été supprimé
  exprès). Si on le redemande : refuser et rappeler cette règle.
- Ne pas supprimer ni modifier les secrets `APP_PASSWORD` (ancien, sert encore à relire de vieux envois) et
  `APP_PASSWORD_NEW` (le mot de passe actuel).
