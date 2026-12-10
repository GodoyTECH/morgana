import { useEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { ErrorNotice } from './ui';

function PhotoPreview({file,onRemove,disabled}:{file:File;onRemove:()=>void;disabled:boolean}) {
  const [preview,setPreview]=useState('');
  useEffect(()=>{
    const url=URL.createObjectURL(file);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[file]);
  return <li className="photo-preview">
    {preview&&<img src={preview} alt=""/>}
    <span title={file.name}>{file.name}</span>
    <button type="button" className="icon-btn" aria-label={'Remover '+file.name} disabled={disabled} onClick={onRemove}><X size={17}/></button>
  </li>;
}

export function PhotoPicker({files,onChange,multiple=false,disabled=false}:{
  files:File[];onChange:(files:File[])=>void;multiple?:boolean;disabled?:boolean;
}) {
  const input=useRef<HTMLInputElement>(null);
  const [error,setError]=useState('');
  return <div className="photo-picker">
    <div className="photo-picker-action">
      <input ref={input} hidden type="file" name="photo" aria-label="Selecionar fotografias"
        multiple={multiple} disabled={disabled} accept="image/jpeg,image/png,image/webp" onChange={event=>{
          const picked=Array.from(event.currentTarget.files||[]);
          const valid=picked.filter(file=>file.size>0&&file.size<=4*1024*1024);
          event.currentTarget.value='';
          setError(valid.length<picked.length?'Selecione fotografias de até 4 MB por arquivo.':'');
          if(valid.length)onChange(multiple?[...files,...valid]:valid);
        }}/>
      <button type="button" className="btn photo-picker-button" disabled={disabled} onClick={()=>input.current?.click()}>
        <ImagePlus size={19}/> {multiple?'Adicionar fotos':'Adicionar foto'}
      </button>
      <small>JPEG, PNG ou WebP · até 4 MB</small>
    </div>
    <ErrorNotice message={error}/>
    {files.length>0&&<ul className="photo-previews" aria-label="Fotografias selecionadas">
      {files.map((file,index)=><PhotoPreview key={file.name+'-'+file.lastModified+'-'+index} file={file} disabled={disabled}
        onRemove={()=>onChange(files.filter((_,position)=>position!==index))}/>)}
    </ul>}
  </div>;
}
