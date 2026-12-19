![](https://img.shields.io/maintenance/no/2019.svg?style=flat)

# DPLOY

**DPLOY is an FTP/SFTP deployment tool built in Node.js** (requires Node.js 22.17 or later)  
Uploads the latest changes by comparing the version on your server with your git repository.


## Install
Install DPLOY and its dependencies globally by running:

```
npm install dploy -g
```

DPLOY 2.x requires **Node.js 22.17 or later** and is published as an ES module.

### Install from source (local testing)
To try a local checkout of DPLOY on a real project before it is published, build it and link it globally:

```
git clone https://github.com/LeanMeanFightingMachine/dploy.git
cd dploy
npm install
npm run build
npm link
```

The global `dploy` command now points to your checkout (`dploy --version` prints the version from its `package.json`). `npm link` replaces any `dploy` that was installed from npm.

* After changing `src/`, run `npm run build` again (or keep `npm run dev` running): the global command uses the new build right away, without linking again.
* With a Node.js version manager (nvm, fnm…), the link only exists for the Node.js version that was active when you ran `npm link`.
* To remove it, run `npm unlink -g dploy`, then `npm install dploy -g` to get the published version back.

## What's new in 2.0
* Rewritten in **TypeScript** (previously CoffeeScript) and bundled with **[Vite](https://vite.dev)** (previously Grunt).
* Requires Node.js 22.17 or later; the package is now an ES module.
* Fewer, up-to-date dependencies: [basic-ftp](https://github.com/patrickjuchli/basic-ftp) replaces `ftp`, [ssh2](https://github.com/mscdex/ssh2) is updated to 2.x, and [yaml](https://eemeli.org/yaml/) replaces `yamljs`. Colors, prompts and glob matching now use Node.js built-ins instead of `colors`, `prompt`, `minimatch` and `glob-expand`.
* **publicKey** is deprecated and ignored: the public key is derived from the **privateKey**.
* **secure** (FTPS) accepts `true` (explicit) or `implicit`; the legacy `control` value is treated as `true`.
* Unit tests with [Vitest](https://vitest.dev).

## Help
```
dploy --help
```

## Version
```
dploy --version
```

## Commands
### dploy
Will deploy the first environment that you have on your `dploy.yaml`

### dploy install
Will install the `dploy.yaml` file and set up a `post-commit` script on your `.git/hooks` folder so you can _DPLOY_ from your commit message as well.

### dploy …rest
Anything else after the `dploy` command will be used as an environment, like this:  
  
```
dploy dev stage production
```  
In this case _DPLOY_ will expect to find **dev**, **stage** and **production** configs on your `dploy.yaml` file.

## Basic example
If you only have one server, just name whatever you want and run `dploy`.   

```
server_name:
    host: "ftp.myserver.com"
    user: "user"
    pass: "password"
    path:
        local: "deploy/"
        remote: "public_html/"
```

Deploying on the command line:

```
dploy
```

You can also set the environment that you want to upload:  
  
```
dploy server_name
```

## Attributes of the dploy.yaml
### scheme
* Type: `String`  
* Default: `ftp`  

_DPLOY_ has two available schemes: **ftp** and **sftp**. You must provide this information, because we don't like to play guessing games.

### host
* Type: `String`  
* Default: `none`

### port
* Type: `Number`  
* Default: `21` when ftp and `22` when sftp

The port that your hosting server is using. Note that the default value is different depending on **scheme** that you are using.

### user
* Type: `String`  
* Default: `none`

### pass
* Type: `String`  
* Default: `none`

If you don't set a password and if you are using SFTP, DPLOY will try look for the **privateKey**.  
But if we can't find any of those options, you will be prompted to type the password manually.

### privateKey
* Type: `path`  
* Default: `none`  
* Scheme: `sftp`  

When using SFTP, you can set the path of your private key instead of the password. The default locations are usually:
```
privateKey: ~/.ssh/id_rsa
privateKey: ~/.ssh/id_dsa
```

### passphrase
* Type: `String`  
* Default: `none`  
* Scheme: `sftp`  

For an encrypted private key, this is the passphrase used to decrypt it.

### publicKey
Deprecated: the public key is now derived from the **privateKey**, this option is ignored.

### secure
* Type: `mixed`  
* Default: `false`  
* Scheme: `ftp`  

Set this parameter only if you are using FTPS. Set to `true` for explicit FTPS (control and data connections encrypted) or `implicit` for implicit FTPS. The legacy `control` value is treated as `true`.

### secureOptions
* Type: `object`  
* Default: `none`  
* Scheme: `ftp`  

Additional [TLS options](https://nodejs.org/api/tls.html#tlsconnectoptions-callback) to be passed together with the `secure` parameter.

### revision
* Type: `String`  
* Default: `.rev`  

To check the different between your local files and what's on the server, we have to create a temporary file with the reference of the last commit you've uploaded. This parameter defines the name of this file.

### slots
* Type: `Number`  
* Default: `1`  

To make the upload faster, you can create multiple connections to your server.

### check
* Type: `Boolean`  
* Default: `false`  

If you set this parameter to `true`, you will be prompted to confirm the list of files before the actual action.

### branch
* Type: `String` or `Array`  
* Default: `none`  

You can set a list of branches that are allowed to deploy to your server. This will also help you to avoid accidental uploads to different servers.  
Note that you can also set a string (a single branch), rather than a list.

### path.local
* Type: `String`  
* Default: `none`  

The local folder that you want to upload to the server. If you don't set anything, the entire folder of your project will be uploaded.

### path.remote
* Type: `String`  
* Default: `none`    

The remote folder where your files will be uploaded. If you don't set anything, your files will be uploaded to the root of your server. We **highly recommend** that you set this!

### exclude  
* Type: `Array`  
* Default: `none`    

Exclude files that are tracked by git, but that you don't want on your server. You can target individual files or use [glob patterns](#glob-patterns) to target multiple files and file types.
  
* Individual files: `exclude: ["dploy.yaml", "package.json", "path/to/file.js"]`.
* Using glob: `exclude: ["*.yaml", "*.json", "path/**/*.js", "**/*.md"]`.

### include
* Type: `Object`  
* Default: `none`    

The **include** parameter is similar to the **exclude**. But instead of an array, it expects an object.  
The **key** of your object is what *DPLOY* is gonna search locally and the **value** of your object is the destination on the remote server (this path is relative to the **path.remote**!). Again you can also target individual files or multiple using [glob patterns](#glob-patterns) on the key of your object.

```
include:
    "videos/kitty.mp4": "videos/"
    "videos/*.mp4": "another/folder/inside/remote/path/"
    "*.json": "data/"
```

### Glob patterns
The **exclude** and **include** patterns support `*` (any characters except `/`), `**` (any number of folders), `?` (a single character), `[abc]` / `[!abc]` (character classes) and `{a,b}` (alternatives). Dotfiles are matched like any other file. Each pattern is a single glob: to match several extensions, use `"*.{json,yaml,xml}"` instead of separating patterns with spaces.

## Ignore include flag
If you are using the **include** parameter on your `dploy.yaml`, you will note that those files will always be uploaded to the server, no matter if they were modified or not (because they aren't necessarily tracked by git).  
In order to avoid re-uploading those files all the time, there's a tag called `--ignore-include` that you can set when calling _DPLOY_.  
  
```
dploy stage --ignore-include
```  
Or using a shortcut:  
  
```
dploy stage -i
```

## Catchup flag
If you already have your files on the server (from a previous manual upload or if you somehow deleted the revision file), setting this flag will upload only the revision file and nothing more. It can be used for multiple servers too.
  
```
dploy stage --catchup
```  
Or using a shortcut:  
  
```
dploy stage -c
```

## Multiple environments
Most of the times we have to work on different environments (dev, stage, production…).  
With _DPLOY_ is really easy to make multiple deploys using a single command. All you need to do is create different configurations on your `dploy.yaml` file, like this:

```
dev:
    host: "dev.myserver.com"
    user: "dev_user"
    pass: "dev_password"
    path:
        local: "deploy/"
        remote: "public_html/"

stage:
    host: "stage.myserver.com"
    user: "stage_user"
    pass: "stage_password"
    path:
        local: "deploy/"
        remote: "public_html/"

production:
    host: "myserver.com"
    user: "production_user"
    pass: "production_password"
    path:
        local: "deploy/"
        remote: "public_html/"
```

Deploy to **stage** environment only:

```
dploy stage
```
Or if you want to upload to more than one environment:  
  
```
dploy dev stage production
```

## Including and excluding files
This example will upload your local `deploy` folder to your remote `public_html` folder and:    

* Will **include** all `.mp4` files inside your `videos` folder to a remote folder named `funny` on your server.
* Will **include** all `json`, `yaml` and `xml` files at your cwd folder to a remote folder named `data`.
* Will **exclude** all `yaml`, `json` from your `deploy` folder.
* Will **exclude** all `js` files inside the folder `deploy/path`.
* Will **exclude** all `md` files from your `deploy` folder.

```
server_name:
    host: "ftp.myserver.com"
    user: "user"
    pass: "password"
    path:
        local: "deploy/"
        remote: "public_html/"
    exclude: ["deploy/*.yaml", "deploy/*.json", "deploy/path/**/*.js", "deploy/**/*.md"]
    include:
        "videos/*.mp4": "funny/"
        "*.{json,yaml,xml}": "data/"
            
```

## Programmatic usage
DPLOY can also be used from a Node.js script (ES modules only):

```js
import DPLOY from "dploy";

// Deploy with a custom config instead of the dploy.yaml file
const dploy = new DPLOY({
    scheme: "sftp",
    host: "myserver.com",
    user: "user",
    privateKey: "~/.ssh/id_rsa",
    path: { local: "deploy/", remote: "public_html/" },
});

const success = await dploy.done; // true when everything was uploaded
```

You can also pass a callback as the second argument: `new DPLOY(config, (success) => { … })`. The package also exports `deployAll(servers, options, config?)`, `Deploy`, `DeployError` and `resolveConfig`, along with their TypeScript types.

# Contribute
Feel free to contribute to DPLOY in any way. If you have any issues, questions or suggestions, just create it at the issues page.  
If you want to create your own fork, follow the instructions bellow to build **DPLOY**:  

DPLOY is written in TypeScript and bundled with [Vite](https://vite.dev):

```
npm install
npm run build      # bundle src/ into lib/
npm run dev        # rebuild on every change
npm run typecheck  # type check with TypeScript
npm test           # run the unit tests with Vitest
npm run check      # typecheck + tests
```

Project layout:

```
src/            TypeScript sources
  cli.ts        entry point used by bin/dploy
  dploy.ts      public API and command line parsing
  deploy.ts     deployment logic (git diff, queue, uploads)
  config.ts     dploy.yaml options and their defaults
  scheme/       FTP (basic-ftp) and SFTP (ssh2) transports
  utils/        glob matching, prompts, terminal colors
test/           Vitest unit tests
generator/      templates used by `dploy install`
lib/            build output (generated by `npm run build`, not committed)
bin/dploy       executable, loads lib/cli.js
```

To test your changes on a real project, see [Install from source](#install-from-source-local-testing).

# Mentions
**DPLOY** was inspired by another great tool written in Ruby, called [dandelion](https://github.com/scttnlsn/dandelion) from [Scott Nelson](https://github.com/scttnlsn).


# License
The MIT License

Copyright (c) 2013 Lean Mean Fighting Machine, Inc. http://lmfm.co.uk

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
