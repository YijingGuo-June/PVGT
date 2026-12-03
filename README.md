<div align="center">

<h2>PVGT: Pixel-Aware Visual Geometry Transformer<br>for Feed-Forward 3D Reconstruction</h2>

<p>
  Yijing Guo<sup>1,2</sup> · Yujiao Shi<sup>1</sup> · Xuying Zhang<sup>2,3†</sup> · Modi Jin<sup>3,2</sup> · Haoran Li<sup>2</sup> · Yanwen Ma<sup>4,2</sup> · <br> Ming-Ming Cheng<sup>3</sup> · Haoyang Huang<sup>2‡</sup> · Nan Duan<sup>2</sup>
</p>
<p><sub><sup>1</sup> ShanghaiTech University &nbsp;·&nbsp; <sup>2</sup> Joy Future Academy, JD &nbsp;·&nbsp; <sup>3</sup> Nankai University &nbsp;·&nbsp; <sup>4</sup> Beihang University<br>† Corresponding author &nbsp;·&nbsp; ‡ Project lead</sub></p>

<p>
  <a href="https://yijingguo-june.github.io/PVGT/"><img src="assets/readme/project-page.png" alt="Project Page" height="36"></a>
  &nbsp;
  <a href="https://arxiv.org/pdf/2612.03790"><img src="assets/readme/paper.png" alt="Paper (PDF)" height="36"></a>
  &nbsp;
  <a href="https://yijingguo-june.github.io/PVGT/#showcase"><img src="assets/readme/gallery.png" alt="Interactive 3D Gallery" height="36"></a>
  &nbsp;
  <a href="https://yijingguo-june.github.io/PVGT/cinematic.html"><img src="assets/readme/films.png" alt="Reconstruction Films" height="36"></a>
  &nbsp;
  <!-- <a href="#release-status"><img src="assets/readme/code-soon.png" alt="Source code coming soon" height="36"></a>
  &nbsp;
  <a href="#release-status"><img src="assets/readme/weights-soon.png" alt="Pretrained weights coming soon" height="36"></a> -->
</p>

<p>
  <a href="#overview">Overview</a> &nbsp;·&nbsp;
  <a href="#method">Method</a> &nbsp;·&nbsp;
  <a href="https://yijingguo-june.github.io/PVGT/#comparisons">Comparisons</a> &nbsp;·&nbsp;
  <a href="#release-status">Release Status</a> &nbsp;·&nbsp;
  <a href="#citation">Citation</a>
</p>

<p>
  <a href="https://yijingguo-june.github.io/PVGT/?hero=clocktower#demo-videos"><img src="assets/readme/clocktower.webp" alt="Clocktower flyover reconstructed by PVGT, with synchronized input inset" width="49%"></a>
  <a href="https://yijingguo-june.github.io/PVGT/?hero=parkour#demo-videos"><img src="assets/readme/parkour.webp" alt="Parkour vault reconstructed by PVGT, with synchronized input inset" width="49%"></a>
</p>

<p><sub>Clocktower flyover and Parkour vault. Insets show the synchronized input footage from <a href="https://mixkit.co/free-stock-video/flying-over-a-small-town-43610/">Mixkit</a> and <a href="https://davischallenge.org/">DAVIS</a>.</sub></p>

</div>

## Overview

PVGT estimates camera poses and dense 3D geometry from unposed images. A full-resolution pixel stream brings fine detail into cross-view attention at the original input resolution and global token count.

- **One sub-patch cell per attention head.** Each cell modulates its paired head’s queries, keys, and values. The head’s output updates the cell with cross-view context.
- **Improved pose and depth on six benchmarks.** Compared with VGGT-Ω-416, mean pose AUC@3° rises from **46.5 to 51.5** and mean depth AbsRel falls from **0.063 to 0.037**, with **0.8%** additional parameters.
- **Transfer to Depth Anything 3.** The same design improves mean pose AUC@3° from **45.9 to 48.8** on DA3-Giant.

## Method

<p align="center">
  <img src="https://yijingguo-june.github.io/PVGT/static/img/method.webp?v=4" alt="PVGT architecture with a full-resolution pixel stream, head-aligned sub-patch cells, and dense geometry prediction">
</p>

## Release Status

- [x] Project page and interactive demos
- [ ] Source code
- [ ] Pretrained model weights

The source code and pretrained model weights will be released soon.

## Citation

```bibtex
@misc{guo2026pvgtpixelawarevisualgeometry,
  title         = {PVGT: Pixel-Aware Visual Geometry Transformer for Feed-Forward 3D Reconstruction},
  author        = {Yijing Guo and Yujiao Shi and Xuying Zhang and Modi Jin
                   and Haoran Li and Yanwen Ma and Ming-Ming Cheng
                   and Haoyang Huang and Nan Duan},
  year          = {2026},
  eprint        = {2612.03790},
  archivePrefix = {arXiv},
  primaryClass  = {cs.CV},
  url           = {https://arxiv.org/abs/2612.03790}
}
```
