// The blind A/B page: one image, two texts in random order, no names on them.
import type { EvalResult } from "./run.ts";
import { VARIANT_LABELS, type VariantName } from "./variants.ts";

export function blindPage(
  results: EvalResult[],
  dataUrl: (image: string) => string,
  [first, second]: [VariantName, VariantName] = ["current", "short"],
) {
  const pairs = [];
  const features = [...new Set(results.map(({ feature }) => feature))];
  for (const current of results) {
    if (current.variant !== first || current.run !== 1 || !current.text)
      continue;
    const short = results.find(
      (item) =>
        item.variant === second &&
        item.run === 1 &&
        item.feature === current.feature &&
        item.image === current.image,
    );
    if (!short?.text) continue;
    const options = [
      { id: VARIANT_LABELS[first], text: current.text },
      { id: VARIANT_LABELS[second], text: short.text },
    ];
    if (Math.random() < 0.5) options.reverse();
    pairs.push({
      feature: current.feature,
      image: dataUrl(current.image),
      name: current.image,
      options,
    });
  }
  pairs.sort((a, b) =>
    `${b.feature}${a.name}`.localeCompare(`${a.feature}${b.name}`),
  );
  const data = JSON.stringify(pairs).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="da"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Hvilket svar ville du sende?</title>
<style>
body{margin:0;background:#080808;color:#f5f5f5;font:17px/1.45 -apple-system,"Helvetica Neue",Arial,sans-serif}
main{max-width:920px;margin:0 auto;padding:28px 20px;display:grid;grid-template-columns:300px 1fr;gap:36px;align-items:center;min-height:calc(100vh - 56px)}
main.done{display:block}img{width:100%;max-height:78vh;object-fit:contain;border-radius:16px}
h1{font-size:24px;margin:4px 0 20px}.n{color:#a3a3a3;font-size:14px}
button{display:block;width:100%;text-align:left;font:inherit;color:inherit;background:#171717;border:1px solid #404040;border-radius:14px;padding:18px;margin-bottom:12px;cursor:pointer}
button:hover,button:focus-visible{border-color:#1970fd;outline:none}.t{text-align:center;color:#a3a3a3}
textarea{width:100%;height:150px;box-sizing:border-box;background:#171717;color:inherit;border:1px solid #404040;border-radius:12px;padding:14px;font:14px/1.5 ui-monospace,monospace}
@media(max-width:700px){main{grid-template-columns:1fr;gap:18px}img{max-height:46vh}}
</style><main></main><script>
const pairs=${data},labels=${JSON.stringify([VARIANT_LABELS[first], VARIANT_LABELS[second]])},features=${JSON.stringify(features)},picks=[],main=document.querySelector("main");
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
function show(){
  main.replaceChildren();const p=pairs[picks.length];if(!p)return finish();
  const img=el("img");img.src=p.image;img.alt="Testbillede";const box=el("div");
  box.append(el("div",(picks.length+1)+" af "+pairs.length,"n"),el("h1",p.feature==="openers"?"Hvilken opener ville du sende?":"Hvilket svar ville du sende?"));
  const pick=id=>{picks.push({billede:p.name,test:p.feature,valg:id});show()};
  for(const o of p.options){const b=el("button",o.text);b.onclick=()=>pick(o.id);box.append(b)}
  const tie=el("button","Lige gode","t"),none=el("button","Ingen af dem","t");tie.onclick=()=>pick("lige");none.onclick=()=>pick("ingen");box.append(tie,none);
  main.append(img,box);
}
function finish(){
  main.className="done";const count=(t,v)=>picks.filter(x=>x.test===t&&x.valg===v).length;
  const line=t=>(t==="openers"?"Openers":"Replies")+": "+labels.map(l=>l+" "+count(t,l)).join(", ")+", lige gode "+count(t,"lige")+", ingen "+count(t,"ingen");
  const bad=picks.filter(x=>x.valg==="ingen").map(x=>x.billede+" ("+x.test+")").join(", ");
  const out=el("textarea");out.readOnly=true;out.value=[...features.map(line),bad&&"Ingen duede: "+bad].filter(Boolean).join("\\n");
  main.append(el("h1","Færdig. Kopiér det her til Claude:"),out);out.focus();out.select();
}
show();
</script></html>`;
}
