<h1 align="center">PVGT: Pixel-Aware Visual Geometry Transformer for Feed-Forward 3D Reconstruction</h1>

<p align="center">
  Yijing Guo, Yujiao Shi, Xuying Zhang, Modi Jin, Haoran Li, Yanwen Ma, Ming-Ming Cheng, Haoyang Huang, Nan Duan
</p>

<p align="center">
  <a href="https://yijingguo-june.github.io/PVGT/"><strong>Project Page</strong></a> ·
  <a href="https://yijingguo-june.github.io/PVGT/#showcase">Interactive 3D Gallery</a> ·
  <a href="https://yijingguo-june.github.io/PVGT/#comparisons">Comparisons</a>
</p>

![PVGT architecture for bidirectional pixel–context exchange and dense geometry prediction](https://yijingguo-june.github.io/PVGT/static/img/method.webp?v=4)

## Overview

PVGT estimates camera poses and dense 3D geometry from unposed images. It pairs each cross-view attention head with a sub-patch cell from a full-resolution pixel stream. The cell modulates the head’s queries, keys, and values, and the attention output updates the cell. This exchange uses the original input resolution and global token count.

On six VGGT-Ω benchmarks, PVGT raises mean pose AUC@3° from 46.5 to 51.5 and lowers mean depth AbsRel from 0.063 to 0.037, with 0.8% additional parameters. Applying the same design to Depth Anything 3 raises its mean pose AUC@3° from 45.9 to 48.8.

## Release checklist

- [x] Project page and interactive demos
- [ ] Source code
- [ ] Pretrained model weights

The source code and pretrained model weights will be released soon.

## BibTeX

```bibtex
@unpublished{guo2027pvgt,
  title  = {{PVGT}: Pixel-Aware Visual Geometry Transformer for Feed-Forward 3D Reconstruction},
  author = {Guo, Yijing and Shi, Yujiao and Zhang, Xuying
            and Jin, Modi and Li, Haoran and Ma, Yanwen
            and Cheng, Ming-Ming and Huang, Haoyang and Duan, Nan},
  note   = {Manuscript}
}
```
