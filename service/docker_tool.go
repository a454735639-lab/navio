//go:build docker_tool

package main

import (
	"context"
	"fmt"
	"sun-panel/lib/docker"

	"github.com/docker/docker/api/types"
)

// 默认编译不生效（带 build tag "docker_tool"）。
// 需要时：go build -tags docker_tool -o docker-list docker_tool.go
func main() {
	if client, err := docker.NewDockerClient(); err != nil {
		fmt.Println("docker连接错误", err)
	} else {
		options := types.ImageListOptions{}
		if list, err := client.ImageList(context.Background(), options); err != nil {
			fmt.Println("docker查询错误", err)
		} else {
			for _, v := range list {
				fmt.Println(v.ID, v.Labels, v.Containers, v.Size)
			}
		}
	}
}
