// Code generated as local disk fallback (go-bindata not installed in this build).
// 替代 go-bindata 生成的 bindata.go：直接从 service/assets/ 目录读文件，
// 让后端在「前端没构建 / 资源没打包进二进制」的情况下也能正常初始化。
// 正式部署请用 go-bindata 重新生成真实 bindata.go 并提交。

package assets

import (
	"os"
	"path/filepath"
	"strings"
)

// AssetNames 列出当前目录（service/assets/）下的所有文件（含一级子目录）
func AssetNames() []string {
	entries, err := os.ReadDir(".")
	if err != nil {
		return nil
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		names = append(names, "assets/"+e.Name())
	}
	return names
}

// Asset 读取文件。调用方既可能传 "assets/xxx" 也可能传 "xxx"，两者都支持。
// 优先级：
//  1. 如果环境变量 ASSETS_DIR 设置（典型是 "service/assets"），以它为前缀解析
//  2. 否则按调用方传入的相对路径（CWD 决定）解析
//  3. 最后尝试把 "assets/" 前缀去掉再试
func Asset(name string) ([]byte, error) {
	candidates := []string{name}
	if d := os.Getenv("ASSETS_DIR"); d != "" {
		// 强制指向开发目录下的 assets/，避免依赖 CWD
		if stripped, ok := strings.CutPrefix(name, "assets/"); ok {
			candidates = append(candidates, filepath.Join(d, stripped))
		} else {
			candidates = append(candidates, filepath.Join(d, name))
		}
	}
	if stripped, ok := strings.CutPrefix(name, "assets/"); ok {
		candidates = append(candidates, stripped)
	}
	if p, err := filepath.Abs(name); err == nil {
		candidates = append(candidates, p)
	}
	for _, c := range candidates {
		if b, err := os.ReadFile(c); err == nil {
			return b, nil
		}
	}
	return nil, os.ErrNotExist
}

// AssetInfo 简化实现：只 stat 一次，拿不到就返回 nil
func AssetInfo(name string) (*AssetFileInfo, error) {
	candidates := []string{name}
	if stripped, ok := strings.CutPrefix(name, "assets/"); ok {
		candidates = append(candidates, stripped)
	}
	if p, err := filepath.Abs(name); err == nil {
		candidates = append(candidates, p)
	}
	for _, c := range candidates {
		if fi, err := os.Stat(c); err == nil {
			return &AssetFileInfo{data: fi}, nil
		}
	}
	return nil, os.ErrNotExist
}

// AssetDir 简单读目录名列表（本场景很少用，保持可用即可）
func AssetDir(name string) ([]string, error) {
	entries, err := os.ReadDir(name)
	if err != nil {
		return nil, err
	}
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		if e.IsDir() {
			names = append(names, e.Name()+"/")
		} else {
			names = append(names, e.Name())
		}
	}
	return names, nil
}

// AssetFileInfo 简化实现，满足调用方用到的 Size/Mode/IsDir 即可
type AssetFileInfo struct {
	data os.FileInfo
}

func (a *AssetFileInfo) Size() int64         { return a.data.Size() }
func (a *AssetFileInfo) Mode() os.FileMode   { return a.data.Mode() }
func (a *AssetFileInfo) IsDir() bool         { return a.data.IsDir() }
