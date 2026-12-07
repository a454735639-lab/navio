package siteFavicon

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path"
	"regexp"
	"strconv"
	"strings"
	"sun-panel/lib/cmn"
	"sun-panel/lib/netguard"
	"time"

	"github.com/PuerkitoBio/goquery"
)

func IsHTTPURL(url string) bool {
	httpPattern := `^(http://|https://|//)`
	match, err := regexp.MatchString(httpPattern, url)
	if err != nil {
		return false
	}
	return match
}

func GetOneFaviconURL(urlStr string) (string, error) {
	iconURLs, err := GetFaviconURLs(urlStr)
	if err != nil {
		return "", err
	}

	if len(iconURLs) > 0 {
		// 修复：找到图标时应返回 URL + nil，原实现误返回 error 导致真实图标永远被丢弃
		return iconURLs[0], nil
	}

	return "", fmt.Errorf("not found ico")
}

// 获取远程文件的大小（带 SSRF 防护）
func GetRemoteFileSize(url string) (int64, error) {
	if _, err := netguard.ValidateURL(url); err != nil {
		return 0, err
	}
	resp, err := netguard.NewSafeClient(10 * time.Second).Head(url)
	if err != nil {
		return 0, err
	}
	defer resp.Body.Close()

	// 检查HTTP响应状态
	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("HTTP request failed, status code: %d", resp.StatusCode)
	}

	// 获取Content-Length字段，即文件大小
	size := resp.ContentLength
	return size, nil
}

// 下载图片
func DownloadImage(url, savePath string, maxSize int64) (*os.File, error) {
	// 远程文件大小探测：HEAD 仅作参考，失败不阻断下载。
	// 很多公网 CDN/图床拒绝 HEAD(403/405) 或对 HEAD 不回 Content-Length，
	// 但 GET 能正常返回图片——这正是「预览能显示、保存却失败」的主因。
	// 真正的大小限制改在下面的流式拷贝里用 LimitReader 兜底。
	fileSize, sizeErr := GetRemoteFileSize(url)
	if sizeErr == nil && fileSize > 0 && fileSize > maxSize {
		return nil, fmt.Errorf("文件太大，不下载。大小：%d字节", fileSize)
	}

	// 发送HTTP GET请求获取图片数据（带 SSRF 防护）
	response, err := netguard.NewSafeClient(10 * time.Second).Get(url)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()

	// 检查HTTP响应状态
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP request failed, status code: %d", response.StatusCode)
	}

	urlFileName := path.Base(url)
	fileExt := path.Ext(url)
	fileName := cmn.Md5(fmt.Sprintf("%s%s", urlFileName, time.Now().String())) + fileExt

	destination := strings.TrimRight(savePath, "/") + "/" + strings.TrimLeft(fileName, "/")

	// 创建本地文件用于保存图片
	file, err := os.Create(destination)
	if err != nil {
		return nil, err
	}
	defer file.Close()

	// 将图片数据写入本地文件；LimitReader 兜底大小上限（HEAD 不可靠时的真正防线）
	// 多读 1 字节用于判断是否超限
	if _, err := io.Copy(file, io.LimitReader(response.Body, maxSize+1)); err != nil {
		return nil, err
	}

	// 实际内容超过上限：判定过大并清理残留文件
	if fi, ferr := file.Stat(); ferr == nil && fi.Size() > maxSize {
		os.Remove(destination)
		return nil, fmt.Errorf("文件太大，不下载。实际大小：%d字节", fi.Size())
	}

	return file, nil
}

func GetOneFaviconURLAndUpload(urlStr string) (string, bool) {
	//www.iqiyipic.com/pcwimg/128-128-logo.png
	iconURLs, err := GetFaviconURLs(urlStr)
	if err != nil {
		return "", false
	}

	for _, v := range iconURLs {
		// 标准的路径地址
		if IsHTTPURL(v) {
			return v, true
		} else {
			urlInfo, _ := url.Parse(urlStr)
			fullUrl := urlInfo.Scheme + "://" + urlInfo.Host + "/" + strings.TrimPrefix(v, "/")
			return fullUrl, true
		}
	}
	return "", false
}

func GetFaviconURLs(urlStr string) ([]string, error) {
	var icons []string
	icons = make([]string, 0)
	if _, err := netguard.ValidateURL(urlStr); err != nil {
		return icons, err
	}
	client := netguard.NewSafeClient(10 * time.Second)
	req, err := http.NewRequest("GET", urlStr, nil)
	if err != nil {
		return icons, err
	}

	// 设置User-Agent头字段，模拟浏览器请求
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3")

	resp, err := client.Do(req)
	if err != nil {
		return icons, err
	}

	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return icons, errors.New("HTTP request failed with status code " + strconv.Itoa(resp.StatusCode))
	}

	doc, err := goquery.NewDocumentFromReader(resp.Body)
	if err != nil {
		return icons, err
	}

	// 查找所有link标签，筛选包含rel属性为"icon"的标签
	doc.Find("link").Each(func(i int, s *goquery.Selection) {
		rel, _ := s.Attr("rel")
		href, _ := s.Attr("href")

		if strings.Contains(rel, "icon") && href != "" {
			// fmt.Println(href)
			icons = append(icons, href)
		}
	})

	if len(icons) == 0 {
		return icons, errors.New("favicon not found on the page")
	}

	// 获取源地址的协议和主机名（域名）
	sourceUrlInfo, _ := url.Parse(urlStr)
	for k, v := range icons {
		// 标准的路径地址
		if !IsHTTPURL(v) {
			fullUrl := sourceUrlInfo.Scheme + "://" + sourceUrlInfo.Host + "/" + strings.TrimPrefix(v, "/")
			icons[k] = fullUrl
		}
	}

	return icons, nil
}
