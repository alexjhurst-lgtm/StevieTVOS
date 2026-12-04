# RC3 cinematic backdrop sources

| Application use | Source master | Provenance and rights |
| --- | --- | --- |
| Home | `home.jpg` | Alessandro Sacchi, *Seceda mountains at dusk*, taken in Seceda, Italy. The original is 4,272 × 2,848. Wikimedia Commons records the January 2017 publication under CC0 1.0. Unsplash also identifies the photo as free under its license. [Wikimedia original and licence](https://commons.wikimedia.org/wiki/File:Seceda_mountains_at_dusk_(Unsplash).jpg) · [Photographer’s page](https://unsplash.com/photos/bofqoHluuaQ) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Entertainment | `cinema.png` | Original OpenAI-generated photographic treatment of a fictional velvet cinema |
| Gallery | `gallery.png` | Original OpenAI-generated museum interior. The framed images are decorative fictional works and do not supply catalogue art |
| Today | `clear.png`, `weather.png`, `storm.png` | Original OpenAI-generated illustrative weather skies. Static night and mist grades derive from these plates. The skies depict no real weather event |
| Home Control | `living.png` | Original OpenAI-generated contemporary interior |
| Ambient | `lake.png` | Original OpenAI-generated misty lake and forest |
| Memories | `coast.png` | Original OpenAI-generated coastal holiday sunset |
| Settings, Sports, Connect and companion pairing | `curves.png` | Original OpenAI-generated charcoal architectural curves |

The request supplied written references. No exact source for the remaining reference photographs was identifiable from that description. The generated alternatives were created from those written descriptions without reference-image inputs and are provided for owner review. The output is bundled under the repository licence to the extent rights apply, based on the applicable OpenAI terms for output. [OpenAI terms on output ownership](https://openai.com/policies/terms-of-use/)

The shipped JPEGs are deliberately cropped, graded and compressed derivatives. The source masters are inputs to `python3 scripts/grade-stevie-scenes.py <master-directory>`, which uses Pillow during asset preparation. Personal Memories backdrops are opt-in and use the selected album's first available local photo. They are outside this asset register, bundle and Git.
