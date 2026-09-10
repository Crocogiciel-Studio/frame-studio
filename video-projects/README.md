# video-projects/

This is where your work lands. One folder per shoot, dated:

    video-projects/YY-MM-DD-subject-in-kebab/

The simplest path is to let the skill handle it — open Claude Code at the root and run
`/reel-format`. It asks one question, picks the format and creates the folder with its
skeleton.

By hand:

    mkdir video-projects/26-01-15-my-subject
    cp -R style-templates/reel-01-split-carte/. video-projects/26-01-15-my-subject/
    cd video-projects/26-01-15-my-subject
    # then edit meta.json, drop your rush into assets/, and follow PROCESS.md

Each project is self-contained: `index.html`, `compositions/`, `assets/`, `renders/`,
`hyperframes.json`, `meta.json`.
