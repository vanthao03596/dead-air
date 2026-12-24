import os, sys
from PIL import Image
S=os.environ.get('SHOTS',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','shots'))+'/'; out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); ims=[Image.open(S+n+'.png').convert('RGB') for n in sys.argv[4:]]
h=int(ims[0].height*w/ims[0].width); o=Image.new('RGB',(cols*w,((len(ims)+cols-1)//cols)*h))
for i,x in enumerate(ims): o.paste(x.resize((w,int(x.height*w/x.width))),((i%cols)*w,(i//cols)*h))
o.save(S+out+'.png')
