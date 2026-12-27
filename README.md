<p align="center"><img src="client/public/assets/ember.svg" width="160" alt="Ember, a flame"></p>

# Ember

Ember is a free, open source voice assistant for small businesses, made by JumpLite Tech. Talk to your Windows PC, or type, and Ember does the office work with you.

Ember shows itself as a fire that moves with its voice. You can switch to Ember's avatar, or use your own picture.

## Install
You need Windows 11, about 4 GB of free space, and a Claude account that includes Claude Code. Ember is free, Claude is not: it is a paid service from Anthropic, with its own price and limits.

1. Press the green **Code** button on this page, then **Download ZIP**. Unzip it in a folder where it can stay.
2. Double-click **Install Ember.cmd**. Windows may ask if you trust it. It gets everything else and asks a few questions about your business.
3. Open a new terminal, type `claude` and sign in. You do this once.
4. Open **Ember** on your desktop.

This installer is new and has only been tested on one PC. If it stops, [open an issue](https://github.com/Jumplitetech/ember-desktop/issues) and paste the last lines. Leave out passwords and customer details.

## What it does for a business
| Say | Ember |
| --- | --- |
| "Make an invoice for three hours of cleaning at 40" | Makes a PDF and keeps the list of who still owes you |
| "I paid 45 for gas" | Keeps a simple book of income and costs |
| "How did we do this month?" | Works it out from that book |
| "Help me answer this customer" | Writes the reply in your tone. You send it |
| "Plan this week's posts" | Writes posts, flyers and web text |
| "Read this contract to me" | Explains it and lists what to ask a lawyer |
| "What needs me today?" | Goes through email and calendar, if you connected them in Claude |

It can also open programs, look at the screen, click and type for you. Your answers are in `ember/BUSINESS.md`: add your prices and terms there. Each job is a plain text file in `ember/skills`, so you can change one or add your own.

Ember makes mistakes. Check amounts, names and dates before you use them. It is not an accountant or a lawyer.

## Use it
1. Open Ember.
2. Type in the box at the bottom, or press **Talk**, or Ctrl + Alt + J in any program. Speak normally, no key to hold. Press again to stop listening.
3. When something needs your OK, a yellow card shows exactly what. Press Allow, or say yes. Commands and connected accounts always need a press.
4. Say "stop", press Stop, or press Escape twice to end the work.
5. Ctrl + Alt + K brings the window to the front.

## The fire, the avatar, or your own picture
Choose in **Settings**, **How Ember looks**.
The fire is orange and moves with the voice while Ember speaks, blue at work, gold when it needs an answer, and low coals at rest. Press it to start or stop listening.

<img src="client/src/pages/Conversation/components/AudioVisualizer/ember.jpg" width="220" alt="Ember's avatar, a character made with AI">

*Ember's avatar is a character made with AI.* **Ember's avatar** moves on your PC: the mouth follows the loudness and pitch of the voice, not the exact words, the eyes blink and look around, and it nods while you talk.

To use a picture: **My own picture**, **Choose a picture**. Ember keeps a square copy in `data/avatar.png` on your PC, which git ignores. A ring around it has the colour of what is going on and glows with the voice. The picture itself does not move. Use a picture you have the right to use, and say so if it was made with AI.

## Set it up by hand, or make it better
Needed: Python 3.12 or 3.13, `pip install -r requirements.txt`, `python tools/setup.py`, and Claude Code. Start it with `python -X utf8 engine/app.py`.

`ember.json` holds your folders, `ember.example.json` shows all of them. These are extras. Ember works without them:
- **A more natural voice**: speech.cpp 0.20.1 with `Qwen3-TTS-12Hz-0.6B-CustomVoice-Q8_0.gguf` in its `models`, and a graphics card. Made on a GTX 1070 with 8 GB.
- **Better hearing**: a `parakeet` folder in the same `models`. Without it Ember uses Whisper.
- **The Videos page**: FFmpeg.
- **When Claude is away**: Ollama with the models named in `engine/brain.py`.
- **Your own email domain**: set `INSIDE` in `engine/autonomy.py`. It decides which addresses count as inside your business when full autonomy is on. Do this before you switch it on.

The window is already built in `client/dist`. After a change in `client/src`, run `npm ci` and `npm run build` in `client`.

## Full autonomy
Off is the normal state: Ember asks. On means Ember finishes the task without asking. Use the switch at the top right, `/autonomy on`, `/autonomy on 2h`, `/autonomy off`, or your voice. It ends after 4 hours unless you give a time. Spending money, deleting for good, password or security changes, and sending confidential information outside the organization are skipped even then. This is checked by names and words, and no check of this kind catches everything.

## When Claude is not there
At a usage limit, without internet or not signed in, Ember says so and switches to a small local model. Every new request tries Claude first.

## Privacy
- Speech recognition and the voice run on your PC. No sound leaves it.
- The text of a request goes to Claude through your own account. If you let Ember look at the screen, that picture goes to Claude too.
- The conversation is kept in `data/history.jsonl`. "New conversation" deletes it.

## Parts
- `client`: the window, adapted from the client of NVIDIA PersonaPlex.
- `engine`: `app.py` window and settings, `config.py` your folders, `session.py` the live conversation, `brain.py` Claude Code and the local models, `voice.py` and `natural.py` voice and hearing, `autonomy.py` the switch, `attach.py` files in a message, `studio.py` the Videos page.
- `ember`: the business and office skills.
- `tools`: the installer.
- `tests`: `fire.py`, `own_picture.py`, `look.py`, `attach.py`, `studio.py` and `autonomy.py` need no microphone and no Claude. The others use the real voice, microphone or Claude; the first line of each says which.

## License
Open source under the [MIT license](LICENSE): use it, change it, share it, also in a business. Work by others is listed in `THIRD-PARTY.md` and keeps its own license.

The license is for the code and the text. The JumpLite Tech name and logo, and the picture of Ember's avatar that wears it, stay with JumpLite Tech. If you share your own version, use the fire or your own picture.
