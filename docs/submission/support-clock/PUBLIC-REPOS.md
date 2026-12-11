# The file check on 1,000 real projects

Read on 2026-12-08. The projects are the 1,000 most starred public repositories on GitHub. 882 of them are not archived and changed in the last year; the numbers below are for those.

Only the version files at the top of each project were read, each at one commit. The app's own file reader read them. Each version was held against endoflife.date, the list the app asks.

## What was found

| Question | Projects | Past end of support |
| --- | --- | --- |
| Files that name the version that runs (container files, compose files, version files) | 260 | **61 (23.5%)** |
| The same, leaving Rust out (Rust supports only its newest release) | 260 | 49 (18.8%) |
| Of those, support ended more than a year ago | 260 | 27 |
| Files that name the oldest version a project still accepts (package.json, go.mod, pyproject.toml and others) | 385 | 140 (36.4%) |

These are widely used, well run projects. Of those that name what they run, 23.5% name something past its end of support (18.8% without Rust).

## By product, files that name what runs

This table counts lines. The list further down has one row for each file and release, so a file that names one release on two lines counts 2 here and has 1 row there.

| Product | Lines judged | Past end of support |
| --- | --- | --- |
| nodejs | 237 | 17 |
| python | 93 | 6 |
| postgresql | 46 | 3 |
| alpine-linux | 42 | 6 |
| go | 38 | 3 |
| debian | 37 | 0 |
| redis | 32 | 6 |
| rust | 23 | 20 |
| ubuntu | 20 | 2 |
| mariadb | 16 | 6 |
| ruby | 11 | 0 |
| mysql | 10 | 3 |
| bun | 9 | 0 |
| clickhouse | 6 | 1 |
| valkey | 5 | 0 |
| eclipse-temurin | 4 | 0 |
| caddy | 3 | 0 |
| mongodb | 3 | 0 |
| traefik | 3 | 1 |
| nginx | 3 | 2 |
| keycloak | 2 | 2 |
| rabbitmq | 2 | 2 |
| elasticsearch | 2 | 2 |
| amazon-corretto | 1 | 0 |
| grafana | 1 | 1 |
| memcached | 1 | 0 |
| almalinux | 1 | 0 |
| centos | 1 | 1 |

## How far the reader can be trusted

- 100 readings were drawn at random and read against their lines. All 100 name the product and version written there.
- 573 lines in these projects were not judged, and the app says so for each one instead of guessing. Most name the project's own image or a tool with no published end dates. The rest use a tag that moves, as "latest".
- A default written for a variable can be changed when the image is built. The reading names the default.
- A project may keep an old version on purpose, to test against it. That is the case for a signed exception with a date.

## What these files changed in the reader

The first run judged 448 lines in 230 projects and found 39 projects with a past version. Reading what it missed led to these fixes: a default given for a variable is read; Debian and Ubuntu release words are read; a tag with one number, as redis:7, follows the newest release of that number; more images are known; and text inside a container file is no longer read as an image line. The same files then gave 652 lines in 260 projects and 61 projects with a past version.

## Every line found past its end of support

One row for each file and release. A file that names the same release on two lines has one row, so the rows can be fewer than the lines counted above.

| Ended | Product and release | File, at the commit read |
| --- | --- | --- |
| 2019-04-02 | ubuntu 14.04 | [aria2/aria2 Dockerfile.raspberrypi](https://github.com/aria2/aria2/blob/9e7273583f83e881e3ec067b523ba88724088d2f/Dockerfile.raspberrypi) |
| 2020-10-17 | mariadb 10.1 | [photoprism/photoprism compose.mariadb.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.mariadb.yaml) |
| 2021-04-30 | nodejs 10 | [yarnpkg/yarn Dockerfile.dev](https://github.com/yarnpkg/yarn/blob/c2dda503f3759b5be5f0e24ecd9cf5c97a540147/Dockerfile.dev) |
| 2022-04-27 | redis 5.0 | [jeecgboot/JeecgBoot docker-compose.yml](https://github.com/jeecgboot/JeecgBoot/blob/909c80430912d03b9ebd090b64919a3e187cf183/docker-compose.yml) |
| 2022-05-23 | mariadb 10.2 | [photoprism/photoprism compose.mariadb.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.mariadb.yaml) |
| 2022-11-10 | postgresql 10 | [rapid7/metasploit-framework docker-compose.yml](https://github.com/rapid7/metasploit-framework/blob/094f460ff77eeb2c84bcfbf660237c57f7c54559/docker-compose.yml) |
| 2023-04-06 | grafana 9.3 | [inkonchain/node docker-compose.yml](https://github.com/inkonchain/node/blob/3ea9d0027b706a95362d1879461804aa62d87448/docker-compose.yml) |
| 2023-05-01 | alpine-linux 3.14 | [chubin/cheat.sh Dockerfile](https://github.com/chubin/cheat.sh/blob/06af0000259bde1a347da368225c5962d7ffed3e/Dockerfile) |
| 2023-05-25 | mariadb 10.3 | [photoprism/photoprism compose.mariadb.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.mariadb.yaml) |
| 2023-09-11 | nodejs 16 | [harness/harness Dockerfile](https://github.com/harness/harness/blob/d60f2fc31b882c46fad3e98fdec6a330c479d232/Dockerfile) |
| 2023-09-11 | nodejs 16 | [songquanpeng/one-api Dockerfile](https://github.com/songquanpeng/one-api/blob/8df4a2670b98266bd287c698243fff327d9748cf/Dockerfile) |
| 2023-10-31 | mysql 5.7 | [typeorm/typeorm docker-compose.yml](https://github.com/typeorm/typeorm/blob/a68efbacdfceca3f2b76ffcbdf7de7c1ab8b09a5/docker-compose.yml) |
| 2024-01-16 | mysql 8.2 | [songquanpeng/one-api docker-compose.yml](https://github.com/songquanpeng/one-api/blob/8df4a2670b98266bd287c698243fff327d9748cf/docker-compose.yml) |
| 2024-02-12 | traefik 2.10 | [Zie619/n8n-workflows docker-compose.yml](https://github.com/Zie619/n8n-workflows/blob/94007c1445d9258a7da116646b79473e7c7c3282/docker-compose.yml) |
| 2024-04-23 | nginx 1.24 | [logseq/logseq Dockerfile](https://github.com/logseq/logseq/blob/1614bddaa3c32398db0e10de080c71b16b6f2a9b/Dockerfile) |
| 2024-05-29 | mariadb 11.3 | [photoprism/photoprism compose.mariadb.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.mariadb.yaml) |
| 2024-06-30 | centos 7 | [ventoy/Ventoy Dockerfile](https://github.com/ventoy/Ventoy/blob/a54d7d296a4045dc019fee477dcf33eaa97ac7ef/Dockerfile) |
| 2024-07-29 | redis 7.0 | [Tencent/WeKnora docker-compose.dev.yml](https://github.com/Tencent/WeKnora/blob/3e7749a8d9082336adf0e532393f3f806937426f/docker-compose.dev.yml) |
| 2024-07-29 | redis 7.0 | [laravel/framework docker-compose.yml](https://github.com/laravel/framework/blob/e044a6d6ce0042f88c8a3f9c1f99ca4bf49b9ce7/docker-compose.yml) |
| 2024-09-30 | rabbitmq 3.13 | [firecrawl/firecrawl docker-compose.yaml](https://github.com/firecrawl/firecrawl/blob/1caed7d55e5458b4dfdd5bdf18918929e23dc75a/docker-compose.yaml) |
| 2024-09-30 | rabbitmq 3.13 | [makeplane/plane docker-compose.yml](https://github.com/makeplane/plane/blob/10a3dfeda04cfd8303083fbf54a4577ace290206/docker-compose.yml) |
| 2024-11-21 | mariadb 11.2 | [photoprism/photoprism compose.mariadb.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.mariadb.yaml) |
| 2024-11-28 | rust 1.82 | [aaif-goose/goose Dockerfile](https://github.com/aaif-goose/goose/blob/c8a5a0be5097fac530412965dd7a004f34cf2b71/Dockerfile) |
| 2025-01-15 | keycloak 26.0 | [block/buzz docker-compose.yml](https://github.com/block/buzz/blob/91741cf401211776c9da81bd83e23d417b7304fc/docker-compose.yml) |
| 2025-04-30 | nodejs 18 | [ChatGPTNextWeb/NextChat Dockerfile](https://github.com/ChatGPTNextWeb/NextChat/blob/1d3dc331512929a4b1d3e82354e72acce33b5c7a/Dockerfile) |
| 2025-04-30 | nodejs 18 | [CorentinTh/it-tools .nvmrc](https://github.com/CorentinTh/it-tools/blob/d505845f918e946ec300af7b36efc107e2f66e9e/.nvmrc) |
| 2025-04-30 | nodejs 18 | [Zie619/n8n-workflows docker-compose.dev.yml](https://github.com/Zie619/n8n-workflows/blob/94007c1445d9258a7da116646b79473e7c7c3282/docker-compose.dev.yml) |
| 2025-05-15 | rust 1.86 | [can1357/oh-my-pi Dockerfile](https://github.com/can1357/oh-my-pi/blob/72c608d70e702e7938722c74d384b66f5c869d92/Dockerfile) |
| 2025-05-31 | ubuntu 20.04 | [hashicorp/vault Dockerfile](https://github.com/hashicorp/vault/blob/1dbd3f21bceca24be1b451bdc071e2d8711686a3/Dockerfile) |
| 2025-06-24 | mariadb 10.5 | [photoprism/photoprism compose.mariadb.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.mariadb.yaml) |
| 2025-08-12 | go 1.23 | [jesseduffield/lazydocker Dockerfile](https://github.com/jesseduffield/lazydocker/blob/596fd59df6b088bb1e38c5bb08cd4fbf28b3ebfb/Dockerfile) |
| 2025-11-01 | alpine-linux 3.19 | [Dokploy/dokploy Dockerfile.monitoring](https://github.com/Dokploy/dokploy/blob/3393476934b2e7ac0754b1180d655c46972e72da/Dockerfile.monitoring) |
| 2025-11-01 | alpine-linux 3.19 | [jesseduffield/lazygit Dockerfile](https://github.com/jesseduffield/lazygit/blob/b7ffecd6d5741c50166137a89462d904cd8bb1ab/Dockerfile) |
| 2025-11-13 | postgresql 13 | [ToolJet/ToolJet docker-compose.yaml](https://github.com/ToolJet/ToolJet/blob/ac571cbc0bd89ab276ccdeaa1f92800100e03042/docker-compose.yaml) |
| 2025-12-11 | rust 1.91 | [PostHog/posthog Dockerfile.ml-mirror-image-scrub](https://github.com/PostHog/posthog/blob/00b2ab16f8e04c5a13ff3eba12c67cda0a076424/Dockerfile.ml-mirror-image-scrub) |
| 2025-12-11 | rust 1.91 | [volcengine/OpenViking Dockerfile](https://github.com/volcengine/OpenViking/blob/3dac91954acd1ea3356e994886a2241f14eb7e77/Dockerfile) |
| 2026-01-15 | elasticsearch 7 | [gitroomhq/postiz-app docker-compose.dev.yaml](https://github.com/gitroomhq/postiz-app/blob/2a4f078e5bbb2d0e8ecd02eea9c54f94e749658c/docker-compose.dev.yaml) |
| 2026-01-15 | elasticsearch 7 | [gitroomhq/postiz-app docker-compose.yaml](https://github.com/gitroomhq/postiz-app/blob/2a4f078e5bbb2d0e8ecd02eea9c54f94e749658c/docker-compose.yaml) |
| 2026-02-10 | go 1.24 | [Dokploy/dokploy Dockerfile.monitoring](https://github.com/Dokploy/dokploy/blob/3393476934b2e7ac0754b1180d655c46972e72da/Dockerfile.monitoring) |
| 2026-04-01 | alpine-linux 3.20 | [AlistGo/alist Dockerfile.ci](https://github.com/AlistGo/alist/blob/92e745360766cce32564f94a468cb576f577d27e/Dockerfile.ci) |
| 2026-04-14 | nginx 1.28 | [storytold/photocraft Dockerfile](https://github.com/storytold/photocraft/blob/876ffcfc408dd8a8d4a45a783b75897183fa05a8/Dockerfile) |
| 2026-04-16 | rust 1.94 | [agalwood/Motrix Dockerfile](https://github.com/agalwood/Motrix/blob/b7340277e601c516861082c3b83fcfec1c6ef030/Dockerfile) |
| 2026-04-30 | nodejs 20 | [AlexsJones/llmfit Dockerfile](https://github.com/AlexsJones/llmfit/blob/97594cf222741a699a8844adc38723ffc8813d49/Dockerfile) |
| 2026-04-30 | nodejs 20 | [FuelLabs/fuels-ts .nvmrc](https://github.com/FuelLabs/fuels-ts/blob/637103d5f3210d3edbf0fb10d246d14a998bb414/.nvmrc) |
| 2026-04-30 | mysql 8.0 | [appwrite/appwrite docker-compose.override.yml](https://github.com/appwrite/appwrite/blob/37579f5ef0a05c021549a30722c4a44f7ab77ae3/docker-compose.override.yml) |
| 2026-04-30 | nodejs 20 | [continuedev/continue .nvmrc](https://github.com/continuedev/continue/blob/5522c6f44ca0ac3528b37244818fbfa39b5af470/.nvmrc) |
| 2026-04-30 | nodejs 20 | [drawdb-io/drawdb Dockerfile](https://github.com/drawdb-io/drawdb/blob/479a1c6852ff137e07493ac253ae51138b8efff9/Dockerfile) |
| 2026-04-30 | nodejs 20 | [drawdb-io/drawdb compose.yml](https://github.com/drawdb-io/drawdb/blob/479a1c6852ff137e07493ac253ae51138b8efff9/compose.yml) |
| 2026-04-30 | nodejs 20 | [google-gemini/gemini-cli .nvmrc](https://github.com/google-gemini/gemini-cli/blob/47337ee168e88a99efc7a3f88fefcb539156d9e6/.nvmrc) |
| 2026-04-30 | nodejs 20 | [jgraph/drawio-desktop .nvmrc](https://github.com/jgraph/drawio-desktop/blob/729a0ea81db9e5397c8aad95c6dd013fc758829a/.nvmrc) |
| 2026-04-30 | nodejs 20 | [shadcn-ui/ui .nvmrc](https://github.com/shadcn-ui/ui/blob/c666d3cf934de461faf5ebfb24717cf06ab3bbd5/.nvmrc) |
| 2026-04-30 | nodejs 20 | [spacedriveapp/spacedrive .nvmrc](https://github.com/spacedriveapp/spacedrive/blob/8d732054e89a7db61c9bbb2e56bf37273eaa88d3/.nvmrc) |
| 2026-04-30 | nodejs 20 | [typescript-cheatsheets/react .nvmrc](https://github.com/typescript-cheatsheets/react/blob/c550e41b98f7ec20d993eb3c2acc4cbf6eac2e29/.nvmrc) |
| 2026-05-28 | rust 1.95 | [AlexsJones/llmfit Dockerfile](https://github.com/AlexsJones/llmfit/blob/97594cf222741a699a8844adc38723ffc8813d49/Dockerfile) |
| 2026-05-28 | rust 1.95 | [tw93/Pake Dockerfile](https://github.com/tw93/Pake/blob/3819cd033197e57643791632d9877de9483d1046/Dockerfile) |
| 2026-06-01 | nodejs 25 | [searxng/searxng .nvmrc](https://github.com/searxng/searxng/blob/41017942909eb759cf3f0ed820d7b8001582ef0a/.nvmrc) |
| 2026-08-29 | clickhouse 25.8 | [umami-software/umami docker-compose.test.yml](https://github.com/umami-software/umami/blob/71b7be542490e6b7b342e4cf6873af592fbc1833/docker-compose.test.yml) |
| 2026-10-01 | python 3.10 | [ageitgey/face_recognition Dockerfile](https://github.com/ageitgey/face_recognition/blob/9f3061aaeed9a8756d2c970f5dfe066617a8281d/Dockerfile) |
| 2026-10-01 | python 3.10 | [bitcoin/bitcoin .python-version](https://github.com/bitcoin/bitcoin/blob/aa38c399a16365a2728a9879f65f8eb63674d3a9/.python-version) |
| 2026-10-01 | rust 1.98 | [block/buzz Dockerfile](https://github.com/block/buzz/blob/91741cf401211776c9da81bd83e23d417b7304fc/Dockerfile) |
| 2026-10-01 | rust 1.98 | [block/buzz Dockerfile.loadgen](https://github.com/block/buzz/blob/91741cf401211776c9da81bd83e23d417b7304fc/Dockerfile.loadgen) |
| 2026-10-01 | rust 1.98 | [block/buzz Dockerfile.push-gateway](https://github.com/block/buzz/blob/91741cf401211776c9da81bd83e23d417b7304fc/Dockerfile.push-gateway) |
| 2026-10-01 | rust 1.98 | [block/buzz Dockerfile.sprig](https://github.com/block/buzz/blob/91741cf401211776c9da81bd83e23d417b7304fc/Dockerfile.sprig) |
| 2026-10-01 | rust 1.98 | [block/buzz Dockerfile.webhook-gateway](https://github.com/block/buzz/blob/91741cf401211776c9da81bd83e23d417b7304fc/Dockerfile.webhook-gateway) |
| 2026-10-01 | python 3.10 | [firecracker-microvm/firecracker .python-version](https://github.com/firecracker-microvm/firecracker/blob/90f750c9a2cf77a1857f70b997de928da6e315e3/.python-version) |
| 2026-10-01 | python 3.10 | [google/langextract Dockerfile](https://github.com/google/langextract/blob/0c2cd083f42a4ea5a38fdf6b135eca5e405cc271/Dockerfile) |
| 2026-10-01 | python 3.10 | [karpathy/autoresearch .python-version](https://github.com/karpathy/autoresearch/blob/228791fb499afffb54b46200aca536f79142f117/.python-version) |
| 2026-10-01 | python 3.10 | [karpathy/nanochat .python-version](https://github.com/karpathy/nanochat/blob/92d63d4e8bb4df75c3b71618f31ddde2378b2bcd/.python-version) |
| 2026-10-01 | keycloak 26.7 | [photoprism/photoprism compose.yaml](https://github.com/photoprism/photoprism/blob/8b096e4ba95599af272b0a4ca92e6e9d2aee3a2c/compose.yaml) |
| 2026-10-01 | rust 1.98 | [typst/typst Dockerfile](https://github.com/typst/typst/blob/6415fd743fd4daa85c4edf07106a30aaebc944bf/Dockerfile) |
| 2026-11-01 | alpine-linux 3.21 | [Wei-Shaw/sub2api Dockerfile](https://github.com/Wei-Shaw/sub2api/blob/fa5fcab5f0e3f347aaed94ae038a2f7896b4932b/Dockerfile) |
| 2026-11-01 | alpine-linux 3.21 | [Wei-Shaw/sub2api Dockerfile.goreleaser](https://github.com/Wei-Shaw/sub2api/blob/fa5fcab5f0e3f347aaed94ae038a2f7896b4932b/Dockerfile.goreleaser) |
| 2026-11-12 | rust 1.99 | [GyulyVGC/sniffnet Dockerfile](https://github.com/GyulyVGC/sniffnet/blob/515fca3497a041bbc63e536858eb98e105f0abd2/Dockerfile) |
| 2026-11-12 | rust 1.99 | [juanfont/headscale Dockerfile.tailscale-rs](https://github.com/juanfont/headscale/blob/86fed2d94b0829bbc88f307788ba1fea097f5101/Dockerfile.tailscale-rs) |
| 2026-11-12 | postgresql 14 | [mastodon/mastodon docker-compose.yml](https://github.com/mastodon/mastodon/blob/c89a650f2d2fd306b3ab5778fbd959a78a02530d/docker-compose.yml) |
| 2026-11-12 | rust 1.99 | [meilisearch/meilisearch Dockerfile](https://github.com/meilisearch/meilisearch/blob/b368c98ce55ec1cb87d0682d83e8991d6189a273/Dockerfile) |
| 2026-11-12 | rust 1.99 | [rustfs/rustfs Dockerfile.decommission-local](https://github.com/rustfs/rustfs/blob/3d4b12613c606bce7c8a014a87c420be3013e08a/Dockerfile.decommission-local) |
| 2026-11-12 | rust 1.99 | [rustfs/rustfs Dockerfile.source](https://github.com/rustfs/rustfs/blob/3d4b12613c606bce7c8a014a87c420be3013e08a/Dockerfile.source) |
| 2026-11-12 | rust 1.99 | [storytold/photocraft Dockerfile](https://github.com/storytold/photocraft/blob/876ffcfc408dd8a8d4a45a783b75897183fa05a8/Dockerfile) |
| 2026-11-12 | rust 1.99 | [tinyhumansai/openhuman Dockerfile](https://github.com/tinyhumansai/openhuman/blob/b566c8270ba066034fe8d089bc3eca7b441edbec/Dockerfile) |
| 2026-11-25 | redis 8.6 | [cheaper-inference/OmniRoute docker-compose.prod.yml](https://github.com/cheaper-inference/OmniRoute/blob/b9fcb8958fce5a29f30626061106a5755af7927e/docker-compose.prod.yml) |
| 2026-11-25 | redis 8.6 | [cheaper-inference/OmniRoute docker-compose.selfhost.yml](https://github.com/cheaper-inference/OmniRoute/blob/b9fcb8958fce5a29f30626061106a5755af7927e/docker-compose.selfhost.yml) |
| 2026-11-25 | redis 8.6 | [cheaper-inference/OmniRoute docker-compose.yml](https://github.com/cheaper-inference/OmniRoute/blob/b9fcb8958fce5a29f30626061106a5755af7927e/docker-compose.yml) |

## Run it again

The two scripts are in the app's source: tools/public-repos-fetch.mjs collects the files, tools/public-repos.ts reads them.
