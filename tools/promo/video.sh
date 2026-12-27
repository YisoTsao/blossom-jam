#!/bin/sh
# 把逐格畫面接成兩支無聲預覽影片：橫式 1920×1080、直式 1080×1620（2:3）。開頭是靜態封面。
# 用法：sh tools/promo/video.sh <畫面資料夾> <封面資料夾> <輸出資料夾>
set -e
F=$1; C=$2; O=$3; X="-c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p -movflags +faststart -an"
join() { # $1 每段濾鏡前綴用的尺寸濾鏡陣列由呼叫端以環境變數提供
  ffmpeg -v error -y -loop 1 -framerate 30 -t 1.6 -i "$4" -framerate 30 -i $F/shop/%04d.jpg -framerate 30 -i $F/town/%04d.jpg -framerate 30 -i $F/drop/%04d.jpg -framerate 30 -i $F/fest/%04d.jpg -filter_complex \
  "[0]$5,setsar=1,fps=30,format=yuv420p[a];[1]$SHOP,$1,setsar=1,format=yuv420p[b];[2]$TOWN,$1,setsar=1,format=yuv420p[c];[3]$DROP,$1,setsar=1,format=yuv420p[d];[4]$FEST,$1,setsar=1,format=yuv420p[e];[a][b]xfade=fade:duration=0.3:offset=1.3[x];[x][c]xfade=fade:duration=0.3:offset=7.6[y];[y][d]xfade=fade:duration=0.3:offset=10.7[z];[z][e]xfade=fade:duration=0.3:offset=14[v]" -map "[v]" $X "$3"
}
SHOP=null TOWN=null DROP=null FEST=null
join "scale=1920:1080:flags=lanczos" "" "$O/preview_landscape_1920x1080.mp4" "$C/cover_1920x1080.png" "scale=1920:1080"
# 直式只取遊戲畫面的一段，跟著玩家正在做的事平移。
SHOP="crop=960:1440:x='if(lt(t,2.7),40,if(lt(t,3.5),40+(t-2.7)/0.8*1560,1600))':y=0"
TOWN="crop=960:1440:x=720:y=0" DROP="crop=960:1440:x=800:y=0" FEST="crop=960:1440:x='500+t*110':y=0"
join "scale=1080:1620:flags=lanczos" "" "$O/preview_portrait_1080x1620.mp4" "$C/cover_800x1200.png" "scale=1080:1620:flags=lanczos"
