/**
 * 字体模型
 */
export interface IFont {
  id: number;
  name: string;
  thumbnail: string;
  thumbnail_url: string; // 完整缩略图路径
  url: string;
  url_append: string; // 完整字体文件路径
  createtime: number;
  create_time_text: string;
}
