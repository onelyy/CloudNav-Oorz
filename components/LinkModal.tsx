import React, { useState, useEffect } from 'react';
import { X, Sparkles, Loader2, Pin, Wand2, Trash2, RefreshCw, Palette, Type, Upload } from 'lucide-react';
import { LinkItem, Category, AIConfig } from '../types';
import { generateLinkDescription, suggestCategory } from '../services/geminiService';
import LinkIcon, { buildLucideIcon, isLucideIcon, parseLucideIcon, ICON_COLORS } from './LinkIcon';
import IconSelector from './IconSelector';
import { shrinkDataUrlIcon } from '../utils/image';

interface LinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (link: Omit<LinkItem, 'id' | 'createdAt'>) => void;
  onDelete?: (id: string) => void;
  categories: Category[];
  initialData?: LinkItem;
  aiConfig: AIConfig;
  defaultCategoryId?: string;
}

const LinkModal: React.FC<LinkModalProps> = ({ isOpen, onClose, onSave, onDelete, categories, initialData, aiConfig, defaultCategoryId }) => {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || 'common');
  const [pinned, setPinned] = useState(false);
  const [icon, setIcon] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isFetchingIcon, setIsFetchingIcon] = useState(false);
  const [autoFetchIcon, setAutoFetchIcon] = useState(true);
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [iconColor, setIconColor] = useState(ICON_COLORS[0]);
  const [iconHint, setIconHint] = useState('');
  const [showIconUrl, setShowIconUrl] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [showSuccessMessage, setShowSuccessMessage] = useState(false);
  
  // 当模态框关闭时，重置批量模式为默认关闭状态
  useEffect(() => {
    if (!isOpen) {
      setBatchMode(false);
      setShowSuccessMessage(false);
    }
  }, [isOpen]);
  
  // 成功提示1秒后自动消失
  useEffect(() => {
    if (showSuccessMessage) {
      const timer = setTimeout(() => {
        setShowSuccessMessage(false);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [showSuccessMessage]);

  useEffect(() => {
    if (isOpen) {
      if (initialData) {
        setTitle(initialData.title);
        setUrl(initialData.url);
        setDescription(initialData.description || '');
        setCategoryId(initialData.categoryId);
        setPinned(initialData.pinned || false);
        setIcon(initialData.icon || '');
      } else {
        setTitle('');
        setUrl('');
        setDescription('');
        // 如果有默认分类ID且该分类存在，则使用默认分类，否则使用第一个分类
        const defaultCategory = defaultCategoryId && categories.find(cat => cat.id === defaultCategoryId);
        setCategoryId(defaultCategory ? defaultCategoryId : (categories[0]?.id || 'common'));
        setPinned(false);
        setIcon('');
      }
    }
  }, [isOpen, initialData, categories, defaultCategoryId]);

  // 当URL变化且启用自动获取图标时，自动获取图标
  useEffect(() => {
    if (url && autoFetchIcon && !initialData) {
      const timer = setTimeout(() => {
        handleFetchIcon();
      }, 500); // 延迟500ms执行，避免频繁请求
      
      return () => clearTimeout(timer);
    }
  }, [url, autoFetchIcon, initialData]);

  const handleDelete = () => {
    if (!initialData) return;
    onDelete && onDelete(initialData.id);
    onClose();
  };

  // 缓存自定义图标到KV空间
  const cacheCustomIcon = async (url: string, iconUrl: string) => {
    // 所有落库图标先过一道压缩：data URL 超过 16KB 就缩到 64px
    const compactIcon = await shrinkDataUrlIcon(iconUrl);
    try {
      let domain = url;
      if (domain.startsWith('http://') || domain.startsWith('https://')) {
        const urlObj = new URL(domain);
        domain = urlObj.hostname;
      }
      
      // 将自定义图标保存到KV缓存
      const authToken = localStorage.getItem('cloudnav_auth_token');
      if (authToken) {
        const authIssuedAt = localStorage.getItem('lastLoginTime');
        const response = await fetch('/api/storage', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-auth-password': authToken,
            ...(authIssuedAt ? { 'x-auth-issued-at': authIssuedAt } : {})
          },
          body: JSON.stringify({
            saveConfig: 'favicon',
            domain: domain,
            icon: compactIcon
          })
        });

        if (response.ok) {
          const data = await response.json();
          // 服务端编码回来的图可能也偏大，压一次再落进链接数据
          if (data.icon) return await shrinkDataUrlIcon(data.icon);
          return compactIcon;
        }
      }
    } catch (error) {
      console.log("Failed to cache custom icon", error);
    }

    return compactIcon;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!title || !url) return;
    
    // 确保URL有协议前缀
    let finalUrl = url;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      finalUrl = 'https://' + url;
    }

    let finalIcon = icon;
    if (finalIcon) {
      finalIcon = await cacheCustomIcon(finalUrl, finalIcon);
      setIcon(finalIcon);
    }
    
    // 保存链接数据
    onSave({
      id: initialData?.id || '',
      title,
      url: finalUrl,
      icon: finalIcon,
      description,
      categoryId,
      pinned
    });
    
    // 批量模式下不关闭窗口，只显示成功提示
    if (batchMode) {
      setShowSuccessMessage(true);
      // 重置表单，但保留分类和批量模式设置
      setTitle('');
      setUrl('');
      setIcon('');
      setDescription('');
      setPinned(false);
      // 如果开启自动获取图标，尝试获取新图标
      if (autoFetchIcon && finalUrl) {
        handleFetchIcon();
      }
    } else {
      onClose();
    }
  };

  const handleAIAssist = async () => {
    if (!url || !title) return;
    if (!aiConfig.apiKey) {
        alert("请先点击侧边栏左下角设置图标配置 AI API Key");
        return;
    }

    setIsGenerating(true);
    
    // Parallel execution for speed
    try {
        const descPromise = generateLinkDescription(title, url, aiConfig);
        const catPromise = suggestCategory(title, url, categories, aiConfig);
        
        const [desc, cat] = await Promise.all([descPromise, catPromise]);
        
        if (desc) setDescription(desc);
        if (cat) setCategoryId(cat);
        
    } catch (e) {
        console.error("AI Assist failed", e);
    } finally {
        setIsGenerating(false);
    }
  };

  /** 探一下这个地址能不能真的加载出图（2.5s 超时） */
  const probeIcon = (src: string, timeout = 2500) =>
    new Promise<boolean>((resolve) => {
      const img = new Image();
      const timer = setTimeout(() => { img.src = ''; resolve(false); }, timeout);
      img.onload = () => { clearTimeout(timer); resolve((img.naturalWidth || 0) >= 8); };
      img.onerror = () => { clearTimeout(timer); resolve(false); };
      img.src = src;
    });

  /**
   * 抓图标：先问自己 KV（最快最稳），再按顺序试三个公开源，谁能加载用谁。
   * 抓不到不弹 alert（很烦），只给一行提示让人改用内置图标/首字母。
   */
  const handleFetchIcon = async () => {
    if (!url) return;
    setIsFetchingIcon(true);
    setIconHint('');
    try {
      let domain = url.trim();
      if (!/^https?:\/\//i.test(domain)) domain = `https://${domain}`;
      domain = new URL(domain).hostname;

      // 1) 自己 KV 里抓过的（data URL 直接可用）
      try {
        const r = await fetch(`/api/storage?getConfig=favicon&domain=${encodeURIComponent(domain)}&fetch=true`);
        if (r.ok) {
          const d = await r.json();
          if (d.cached && d.icon) { setIcon(await shrinkDataUrlIcon(d.icon)); return; }
        }
      } catch { /* 继续试公开源 */ }

      // 2) 公开源，按命中率排序（实测 51/74 → 71/74 → 更宽）
      const sources = [
        `https://www.faviconextractor.com/favicon/${domain}?larger=true`,
        `https://faviconsnap.com/api/favicon?url=${domain}`,
        `https://www.google.com/s2/favicons?domain=${domain}&sz=64`,
      ];
      for (const src of sources) {
        if (await probeIcon(src)) {
          setIcon(src);
          cacheCustomIcon(url, src); // 顺手存 KV，下次秒开
          return;
        }
      }
      setIconHint('三个源都没抓到，建议改用「内置图标」或「首字母」');
    } catch {
      setIconHint('URL 看起来不合法，检查一下链接');
    } finally {
      setIsFetchingIcon(false);
    }
  };

  /** 本地上传一张图当图标（内网服务没有 favicon 时的兜底） */
  const handleIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('请选择图片文件'); e.target.value = ''; return; }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const size = 64;
          const canvas = document.createElement('canvas');
          canvas.width = size; canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('no ctx');
          const scale = Math.max(size / img.width, size / img.height);
          const w = img.width * scale, h = img.height * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          setIcon(canvas.toDataURL('image/png'));
          setIconHint('');
        } catch {
          setIcon(raw);
        }
      };
      img.onerror = () => setIcon(raw);
      img.src = raw;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  /** 选内置图标后写回 lucide:Name#color */
  const handlePickIcon = (name: string) => {
    setIcon(buildLucideIcon(name, iconColor));
    setShowIconPicker(false);
    setIconHint('');
  };

  const handleColorChange = (color: string) => {
    setIconColor(color);
    if (isLucideIcon(icon)) {
      const { name } = parseLucideIcon(icon as string);
      setIcon(buildLucideIcon(name, color));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-700">
        <div className="flex justify-between items-center p-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold dark:text-white">
              {initialData ? '编辑链接' : '添加新链接'}
            </h3>
            <button
              type="button"
              onClick={() => setPinned(!pinned)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md border transition-all ${
                pinned 
                ? 'bg-blue-100 border-blue-200 text-blue-600 dark:bg-blue-900/40 dark:border-blue-800 dark:text-blue-300' 
                : 'bg-slate-50 border-slate-200 text-slate-500 dark:bg-slate-700 dark:border-slate-600 dark:text-slate-400'
              }`}
              title={pinned ? "取消置顶" : "置顶"}
            >
              <Pin size={14} className={pinned ? "fill-current" : ""} />
              <span className="text-xs font-medium">置顶</span>
            </button>
            {!initialData && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-md border bg-slate-50 border-slate-200 dark:bg-slate-700 dark:border-slate-600">
                <input
                  type="checkbox"
                  id="batchMode"
                  checked={batchMode}
                  onChange={(e) => setBatchMode(e.target.checked)}
                  className="h-3 w-3 text-blue-600 focus:ring-blue-500 border-slate-300 rounded dark:border-slate-600 dark:bg-slate-700"
                />
                <label htmlFor="batchMode" className="text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer">
                  批量添加不关窗口
                </label>
              </div>
            )}
            {initialData && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                className={`flex items-center gap-1 px-2 py-1 rounded-md border transition-all ${
                  'bg-red-50 border-red-200 text-red-600 hover:bg-red-100 dark:bg-red-900/20 dark:border-red-800/30 dark:text-red-400 dark:hover:bg-red-900/30'
                }`}
                title="删除链接"
              >
                <Trash2 size={14} />
                <span className="text-xs font-medium">删除</span>
              </button>
            )}
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors">
            <X className="w-5 h-5 dark:text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-slate-300">标题</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              placeholder="网站名称"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 dark:text-slate-300">URL 链接</label>
            <div className="flex gap-2">
                <input
                type="text"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                placeholder="example.com 或 https://..."
                />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 dark:text-slate-300">图标</label>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 flex items-center justify-center shrink-0">
                <LinkIcon icon={icon} title={title} size={28} />
              </div>
              <div className="flex flex-wrap gap-2 flex-1">
                <button
                  type="button"
                  onClick={handleFetchIcon}
                  disabled={!url || isFetchingIcon}
                  className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-400 flex items-center gap-1 transition-colors"
                >
                  {isFetchingIcon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  自动抓取
                </button>
                <button
                  type="button"
                  onClick={() => setShowIconPicker(true)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 flex items-center gap-1 transition-colors"
                >
                  <Palette className="w-3.5 h-3.5" />
                  内置图标
                </button>
                <label className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 flex items-center gap-1 transition-colors cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  上传图片
                  <input type="file" accept="image/*" className="hidden" onChange={handleIconUpload} />
                </label>
                <button
                  type="button"
                  onClick={() => { setIcon(''); setIconHint(''); }}
                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 hover:border-red-400 hover:text-red-500 flex items-center gap-1 transition-colors"
                  title="不设图标，用标题首字母 + 自动配色"
                >
                  <Type className="w-3.5 h-3.5" />
                  首字母
                </button>
                <button
                  type="button"
                  onClick={() => setShowIconUrl(v => !v)}
                  className="px-2 py-1.5 text-xs text-slate-400 hover:text-blue-600 transition-colors"
                >
                  {showIconUrl ? '收起自定义' : '自定义'}
                </button>
              </div>
            </div>

            {showIconUrl && (
              <input
                type="url"
                value={icon && !isLucideIcon(icon) ? icon : ''}
                onChange={(e) => setIcon(e.target.value)}
                className="mt-2 w-full p-2 rounded-lg border border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                placeholder="图标图片地址，例如 https://example.com/icon.png"
              />
            )}

            {isLucideIcon(icon) && (
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-xs text-slate-500">颜色</span>
                {ICON_COLORS.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleColorChange(c)}
                    className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${iconColor === c ? 'border-slate-700 dark:border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>
            )}

            {iconHint && <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{iconHint}</p>}

            <div className="flex items-center gap-2 mt-2">
              <input
                type="checkbox"
                id="autoFetchIcon"
                checked={autoFetchIcon}
                onChange={(e) => setAutoFetchIcon(e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-slate-300 rounded dark:border-slate-600 dark:bg-slate-700"
              />
              <label htmlFor="autoFetchIcon" className="text-xs text-slate-500 dark:text-slate-400">
                粘贴链接后自动抓图标
              </label>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
                <label className="block text-sm font-medium dark:text-slate-300">描述 (选填)</label>
                {(title && url) && (
                    <button
                        type="button"
                        onClick={handleAIAssist}
                        disabled={isGenerating}
                        className="text-xs flex items-center gap-1 text-purple-600 dark:text-purple-400 hover:text-purple-700 dark:hover:text-purple-300 transition-colors"
                    >
                        {isGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                        AI 自动填写
                    </button>
                )}
            </div>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all h-20 resize-none"
              placeholder="简短描述..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 dark:text-slate-300">分类</label>
            <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full p-2 rounded-lg border border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
            >
            {categories.map(cat => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
            </select>
          </div>

          <div className="pt-2 relative">
            {/* 成功提示 */}
            {showSuccessMessage && (
              <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 z-10 px-4 py-2 bg-green-500 text-white rounded-lg shadow-lg transition-opacity duration-300">
                添加成功
              </div>
            )}
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors shadow-lg shadow-blue-500/30"
            >
              保存
            </button>
          </div>
        </form>
      </div>

      {showIconPicker && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowIconPicker(false)} />
          <div className="relative w-full max-w-3xl h-[80vh] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
              <h3 className="font-semibold text-slate-800 dark:text-slate-100">选择内置图标</h3>
              <button onClick={() => setShowIconPicker(false)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <IconSelector onSelectIcon={handlePickIcon} />
          </div>
        </div>
      )}
    </div>
  );
};

export default LinkModal;
