"""
Traduit en espagnol, sur le PC, des textes français ou anglais (modèles Helsinki-NLP opus-mt via CTranslate2).

    traducteur.py <entree.jsonl> <sortie.jsonl>

Entrée : une ligne JSON {"k": identifiant, "t": texte} par texte. Sortie : {"k": identifiant, "t": texte espagnol}.
Reprend là où il s'est arrêté : les identifiants déjà présents dans la sortie sont ignorés.
Le texte garde sa mise en forme (listes « - », titres « ### ») ; les passages déjà en espagnol ne sont pas touchés.
"""
import json
import os
import re
import sys
import time

HOME = os.environ.get("NOVAVOX_TRADUCTEUR", r"C:\Users\PC\Documents\novavox-traducteur")
os.environ.setdefault("HF_HOME", os.path.join(HOME, "hf"))

import ctranslate2  # noqa: E402
from transformers import AutoTokenizer  # noqa: E402

# Mots qui n'existent que dans une des trois langues (« de », « la », « en »… sont communs et ne servent à rien).
STOP = {
    "fr": set("le les des du et est pour avec sans dans sur par au aux ce cette ces son sa ses vous votre vos nous qui ne pas ou il elle ils sont être fait très aussi comme entre chez leur leurs peut permet offre dont mais une cet où été ont fois autres plus fond teint visage cheveux soin homme femme enfant noir blanc bleu rouge vert".split()),
    "en": set("the and for with your you is are to of in on this that it from has have can be an as by or at will which more all our not its their one also each other any use when into men women boys girls black white blue sleeve shirt wireless charger".split()),
    "es": set("el los las y es para con sin del por al su sus se lo como más muy una unos unas este esta estos estas tu tus o si ya pero también son está tiene puede así cada otros todo toda hasta desde sobre entre hombre mujer niño niña negro blanco azul rojo verde".split()),
}
WORD = re.compile(r"[a-zA-ZÀ-ÿ']+")


def language(text):
    """'fr' ou 'en' seulement si le texte est nettement dans cette langue ; sinon 'es' (on n'y touche pas)."""
    words = [w.lower() for w in WORD.findall(text)]
    score = {lang: sum(w in stop for w in words) for lang, stop in STOP.items()}
    score["es"] += 3 * len(re.findall(r"[ñ¿¡áíóú]", text))
    score["fr"] += 3 * len(re.findall(r"[èêàùçôîœâû]", text))
    foreign = max(("fr", "en"), key=score.get)
    if score[foreign] >= 2 and score[foreign] > 1.5 * score["es"]:
        return foreign
    # Texte très court : seulement s'il contient une marque évidente de français.
    if len(words) < 4 and foreign == "fr" and score["fr"] >= 3 and score["es"] == 0:
        return "fr"
    return "es"


class Translator:
    def __init__(self, source):
        name = f"opus-mt-{source}-es"
        self.tokenizer = AutoTokenizer.from_pretrained(f"Helsinki-NLP/{name}")
        self.model = ctranslate2.Translator(os.path.join(HOME, name), device="cpu", inter_threads=1, intra_threads=4)

    def run(self, texts):
        tokens = [self.tokenizer.convert_ids_to_tokens(self.tokenizer.encode(t, truncation=True, max_length=500)) for t in texts]
        out = self.model.translate_batch(tokens, beam_size=1, max_decoding_length=400, max_batch_size=64, batch_type="examples")
        return [self.tokenizer.decode(self.tokenizer.convert_tokens_to_ids(r.hypotheses[0]), skip_special_tokens=True) for r in out]


LIST_PREFIX = re.compile(r"^(\s*(?:[-*•]\s+|#{1,6}\s+|\d+\.\s+)?)")
SENTENCE = re.compile(r"(?<=[.!?])\s+")


def cut(sentence, limit=350):
    """Découpe une phrase trop longue (le modèle plafonne à 512 jetons) sur les virgules ou les espaces."""
    parts = []
    while len(sentence) > limit:
        i = max(sentence.rfind(", ", 0, limit), sentence.rfind(" ", 0, limit))
        i = i if i > 50 else limit
        parts.append(sentence[:i + 1].rstrip())
        sentence = sentence[i + 1:]
    return parts + [sentence]


def pieces(text):
    """(préfixe, phrase) pour chaque phrase du texte, et la mise en page pour le reconstituer."""
    layout = []
    for line in text.split("\n"):
        prefix = LIST_PREFIX.match(line).group(1)
        body = line[len(prefix):]
        sentences = [s for s in SENTENCE.split(body) if s] if len(body) > 300 else [body]
        sentences = [c for s in sentences for c in cut(s)]
        layout.append((prefix, sentences))
    return layout


def main(src, dst):
    translators = {}
    done = set()
    if os.path.exists(dst):
        with open(dst, encoding="utf-8") as f:
            done = {json.loads(l)["k"] for l in f if l.strip()}
    todo = []
    with open(src, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                row = json.loads(line)
                if row["k"] not in done:
                    todo.append(row)
    print(f"{len(todo)} textes à traduire ({len(done)} déjà faits)", flush=True)

    started = time.time()
    chunk = 200
    with open(dst, "a", encoding="utf-8") as out:
        for start in range(0, len(todo), chunk):
            rows = todo[start:start + chunk]
            jobs = {"fr": [], "en": []}  # (ligne, index de ligne, index de phrase, phrase)
            layouts = []
            for r, row in enumerate(rows):
                layout = pieces(row["t"])
                layouts.append(layout)
                for li, (_, sentences) in enumerate(layout):
                    for si, s in enumerate(sentences):
                        lang = language(s) if re.search(r"[A-Za-zÀ-ÿ]{3}", s) else "es"
                        if lang in jobs:
                            jobs[lang].append((r, li, si, s))
            for lang, items in jobs.items():
                if not items:
                    continue
                translators.setdefault(lang, Translator(lang))
                items.sort(key=lambda x: len(x[3]))
                results = []
                for b in range(0, len(items), 64):
                    results += translators[lang].run([x[3] for x in items[b:b + 64]])
                for (r, li, si, _), t in zip(items, results):
                    layouts[r][li][1][si] = t
            for row, layout in zip(rows, layouts):
                text = "\n".join(prefix + " ".join(sentences) for prefix, sentences in layout)
                out.write(json.dumps({"k": row["k"], "t": text}, ensure_ascii=False) + "\n")
            out.flush()
            n = start + len(rows)
            rate = n / (time.time() - started)
            print(f"{n}/{len(todo)}  {rate:.1f} textes/s  reste ~{(len(todo) - n) / rate / 3600:.1f} h", flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
