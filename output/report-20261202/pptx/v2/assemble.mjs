import pptxgen from "pptxgenjs";
const pptx = new pptxgen();
pptx.layout = "LAYOUT_16x9";
pptx.author = "Walnut Splitter Lab";
pptx.title = "核桃分料机构仿真实验报告";
for (let i = 1; i <= 14; i++) {
  const n = String(i).padStart(2, "0");
  const s = pptx.addSlide();
  s.background = { color: "0A1628" };
  s.addImage({ path: `${n}.png`, x: 0, y: 0, w: 13.333, h: 7.5 });
}
await pptx.writeFile({ fileName: "核桃分料机构仿真实验报告.pptx" });
console.log("done");
