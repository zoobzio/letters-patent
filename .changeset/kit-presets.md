---
"@letters-patent/kit": patch
---

Add `presets` to the kit config: kit builds a project extends. The scopes, the claims, the descriptions, and the issuers of each preset join the build ahead of the project's own, and the output is one build with one contract. A preset is a package that exports a kit build, a sub-path of one, or a path to an output directory. A layer only adds: a claim two layers request must be the same claim in both, and an issuer id two layers share must name the same issuer.

Add `scopes` to the kit config, and make `resource` optional. A resource document (RFC 9728) describes one deployed resource, so a preset that is none names its scopes in the config, and its build writes no `resource.json`. A config with `resource` names its scopes in the document and cannot set `scopes`. The `resource.json` of a build with presets lists the scopes of every layer.

`assemble` takes the scope list in place of the resource document, `verify` takes an optional resource, and `Kit.resource` is optional.
