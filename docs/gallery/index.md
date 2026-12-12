# 📷 班级相册总览

为兼顾班级纪念与同学个人隐私安全，本公开仓库 **不直接存放班级活动照片原图或未脱敏照片**，所有相册统一托管在 **北大网盘**（可设置校内可见或访问密码），本页面通过 `docs/gallery/albums.json` 接口集中展示各活动相册的网盘跳转入口。

## 北大网盘相册入口

<GalleryPortal />

---

## 班级相册接口说明（`docs/gallery/albums.json`）

新增班级活动相册时，只需先将照片打包上传至 **北大网盘**，再向 `docs/gallery/albums.json` 的 `albums` 数组追加一条记录（或通过 [免 Git 投稿表单](https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml) 提交信息由维护同学代填）：

```json
{
  "title": "2026 秋季班级飞盘活动",
  "date": "2026-11",
  "location": "校内操场",
  "description": "活动合影与精彩瞬间原图打包归档。",
  "tags": ["体育活动", "合影"],
  "accessNote": "校内网盘访问，提取码详见班级群公告",
  "netdiskUrl": "https://disk.pku.edu.cn/..."
}
```

## 隐私与上传规范

> [!IMPORTANT] 公开仓库相册发布约定
> 1. **照片全部存放在北大网盘**：不要将活动照片原图、视频直接提交到 GitHub 仓库，建议打包上传至北大网盘并开启校内可见或密码访问。
> 2. **提取码不要明文公开**：若网盘链接设置了访问密码，请在 `accessNote` 中仅写「提取码见班级群公告」，不要把真实密码直接写在公开仓库中。
> 3. **肖像权与撤回机制**：公开活动相册需经参与同学知情同意；若有同学希望撤下部分照片，请直接在北大网盘调整或通过 [意见建议](/feedback/) 联系维护同学处理。
