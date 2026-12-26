import sys
from PIL import Image
o='/home/user/eGPU/tests/out/'
out,cols,scale=sys.argv[1],int(sys.argv[2]),float(sys.argv[3])
ims=[Image.open(o+n+'.png').convert('RGB') for n in sys.argv[4:]]
w,h=int(ims[0].width*scale),int(ims[0].height*scale)
rows=(len(ims)+cols-1)//cols
im=Image.new('RGB',(w*cols,h*rows))
for i,x in enumerate(ims): im.paste(x.resize((w,h),Image.LANCZOS),((i%cols)*w,(i//cols)*h))
im.save(o+out+'.png')
