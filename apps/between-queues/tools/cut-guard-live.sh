set -e
# Cuts the live guard shot (film 2:10 to 2:24) from the 9 frames in docs/submission/between-queues/film/guard-live. Run from the repo root. Set FF to your ffmpeg (see tools/env.sh).
. tools/env.sh
D=docs/submission/between-queues/film/guard-live
# each frame fitted into 1920x1080 on white
FIT="scale=1920:-2,pad=1920:1080:0:(oh-ih)/2:white,setsar=1,fps=30,format=yuv420p"
parts=""
k=0
for spec in "01 1.6" "02 0.8" "03 0.6" "04 0.6" "05 0.9" "06 1.3" "07 0.7" "08 1.5"; do
  set -- $spec
  "$FF" -hide_banner -loglevel error -y -loop 1 -t $2 -i $D/$1.jpg -vf "$FIT" -c:v libx264 -crf 16 -preset slow $D/p$k.mp4
  parts="$parts file 'p$k.mp4'\n"; k=$((k+1))
done
# the card: hold 1.5 s, then a slow push in on the struck through words over 5 s
"$FF" -hide_banner -loglevel error -y -loop 1 -t 6.5 -i $D/09.jpg -vf "scale=1920:-2,pad=1920:1080:0:(oh-ih)/2:white,setsar=1,fps=30,zoompan=z='if(lt(on,45),1,min(1+(on-45)*0.0027,1.4))':x='(iw-iw/zoom)*0.75':y='(ih-ih/zoom)*0.78':d=1:s=1920x1080:fps=30,format=yuv420p" -c:v libx264 -crf 16 -preset slow $D/p$k.mp4
parts="$parts file 'p$k.mp4'\n"
printf "$parts" > $D/list.txt
"$FF" -hide_banner -loglevel error -y -f concat -safe 0 -i $D/list.txt -c copy $D/guard-live-2m10.mp4
rm -f $D/p*.mp4 $D/list.txt
