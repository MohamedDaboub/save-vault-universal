//! Les écrans spécialisés sont produits par Universal sans créer de fenêtre.
//! Seuls les triangles, les mises à jour de textures et les changements passent au WebView.
use crate::{
    document::{display, kind, root, Change},
    task, Result,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use egui::{
    pos2, vec2, Color32, Context, Event, Modifiers, PointerButton, RawInput, Rect, TextureId,
};
use serde::Deserialize;
use serde_json::{json, Value};
use universal_save_editor::{
    formats::{self, Content},
    game_ui, theme,
};

pub struct Panel {
    ctx: Context,
    draft: Content,
    version: u64,
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Input {
    kind: String,
    x: f32,
    y: f32,
    key: String,
    pressed: bool,
    ctrl: bool,
    shift: bool,
    secondary: bool,
}
#[derive(Deserialize)]
pub struct Request {
    width: f32,
    height: f32,
    scale: f32,
    dark: bool,
    accent: [u8; 3],
    section: String,
    events: Vec<Input>,
    reset: Option<Vec<Change>>,
}

fn event(e: Input) -> Option<Event> {
    let modifiers = Modifiers {
        ctrl: e.ctrl,
        command: e.ctrl,
        shift: e.shift,
        ..Default::default()
    };
    let pos = pos2(e.x, e.y);
    Some(match e.kind.as_str() {
        "move" => Event::PointerMoved(pos),
        "leave" => Event::PointerGone,
        "button" => Event::PointerButton {
            pos,
            button: if e.secondary {
                PointerButton::Secondary
            } else {
                PointerButton::Primary
            },
            pressed: e.pressed,
            modifiers,
        },
        "wheel" => Event::MouseWheel {
            unit: egui::MouseWheelUnit::Point,
            delta: vec2(-e.x, -e.y),
            modifiers,
        },
        "key" => Event::Key {
            key: egui::Key::from_name(&e.key)?,
            physical_key: None,
            pressed: e.pressed,
            repeat: false,
            modifiers,
        },
        "paste" => Event::Paste(e.key),
        "text" => Event::Text(e.key),
        _ => return None,
    })
}
fn id(t: TextureId) -> u64 {
    match t {
        TextureId::Managed(i) => i,
        TextureId::User(i) => i + 1000000,
    }
}

#[tauri::command]
pub async fn frame(revision: u32, request: Request) -> Result<Value> {
    task(move |s| {
        let doc=s.current(revision)?;
        if let Some(changes)=request.reset {
            let ctx=Context::default();
            theme::install_fonts(&ctx);
            theme::apply(&ctx,request.dark);
            let [r,g,b]=request.accent;
            let accent=Color32::from_rgb(r,g,b);
            ctx.style_mut(|style|{
                let v=&mut style.visuals;
                v.panel_fill=if request.dark{Color32::from_rgb(19,20,28)}else{Color32::from_rgb(250,250,255)};
                v.selection.bg_fill=accent.gamma_multiply(0.55);
                v.hyperlink_color=accent;
                v.widgets.active.bg_stroke.color=accent;
                v.widgets.hovered.bg_stroke.color=accent;
                style.spacing.item_spacing=vec2(9.,8.);
            });
            doc.panel=Some(Panel{ctx,draft:doc.preview(changes)?,version:0});
        }
        let panel=doc.panel.as_mut().ok_or("Rechargez la vue du jeu")?;
        let ctx=&panel.ctx;
        let baseline=root(&doc.data.content).ok_or("Aucune vue de jeu")?;
        let game=game_ui::detect(&doc.data.content.kind(),baseline).ok_or("Aucune vue de jeu")?;
        let current=root(&panel.draft).ok_or("Données indisponibles")?;
        let newest=formats::copeck_newest(&doc.data.layers);
        let mut cx=game_ui::GameCtx{root:current,baseline,tree:match &panel.draft{Content::Tree(t)=>Some(t),_=>None},
            edits:vec![],archive:doc.data.layers.iter().find_map(|l|if let formats::Layer::Copeck{name,..}=l{Some((name.as_str(),doc.data.zip_entries.as_slice(),newest.as_deref()))}else{None}),open_entry:None};
        let mut input=RawInput{screen_rect:Some(Rect::from_min_size(pos2(0.,0.),vec2(request.width.clamp(1.,4096.),request.height.clamp(1.,2400.)))),events:request.events.into_iter().filter_map(event).collect(),..Default::default()};
        if let Some(v)=input.viewports.get_mut(&egui::ViewportId::ROOT){v.native_pixels_per_point=Some(request.scale.clamp(1.,2.));}
        let out=ctx.run(input,|ctx|{
            egui::CentralPanel::default().show(ctx,|ui|{
                if let Some((id,names))=game_ui::page_tabs(ctx){
                    if let Some(i)=names.iter().position(|name|name==&request.section){
                        game_ui::open_page(ctx,&id,i);
                    }
                }
                game_ui::set_active_section(ctx,Some(&request.section));
                game_ui::set_data_version(ctx,panel.version);
                let width=(ui.available_width()-18.).max(100.);
                egui::ScrollArea::both().id_salt(&request.section).auto_shrink([false,false]).show(ui,|ui|{
                    ui.set_max_width(width);
                    game_ui::show(game,ui,&mut cx);
                    ui.add_space(16.);
                });
            });
        });
        let mut changes=vec![];
        let mut warning=None;
        let entry=cx.open_entry.take();
        let planned=std::mem::take(&mut cx.edits);
        drop(cx);
        for (ptr,v) in planned {
            let Some(old)=baseline.pointer(&ptr) else{continue};
            if old.is_array()||old.is_object()||old.is_null() ||kind(old)!=kind(&v){warning=Some("Modification structurelle indisponible".to_string());continue}
            let accepted=match &mut panel.draft {
                Content::Tree(t) if t.editable.contains_key(&ptr)=>match t.set(&ptr,v.clone()){
                    Ok(Some(_))=>true,Err(e)=>{warning=Some(e);false},_=>false
                },
                Content::Json{value,..}=>if let Some(slot)=value.pointer_mut(&ptr){*slot=v.clone();true}else{false},
                _=>false
            };
            if accepted{
                panel.version+=1;
                changes.push(json!({"field":{"pointer":ptr,"value":display(old),"kind":kind(old),"locked":false},"value":display(&v)}));
            }
        }
        let mut tex=vec![];
        for (key,delta) in out.textures_delta.set{
            let [width,height]=delta.image.size();
            let pixels:Vec<u8>=match delta.image{
                egui::ImageData::Color(c)=>c.pixels.iter().flat_map(|p|p.to_array()).collect(),
                egui::ImageData::Font(f)=>f.srgba_pixels(None).flat_map(|p|p.to_array()).collect()
            };
            tex.push(json!([id(key),width,height,delta.pos,STANDARD.encode(pixels)]));
        }
        let mut draws=vec![];
        for clipped in ctx.tessellate(out.shapes,out.pixels_per_point){
            let egui::epaint::Primitive::Mesh(m)=clipped.primitive else{continue};
            let mut buf=Vec::with_capacity(m.vertices.len()*20+m.indices.len()*4);
            for v in &m.vertices{
                for x in [v.pos.x,v.pos.y,v.uv.x,v.uv.y]{buf.extend_from_slice(&x.to_le_bytes())}
                buf.extend_from_slice(&v.color.to_array());
            }
            for index in &m.indices{buf.extend_from_slice(&index.to_le_bytes())}
            let rect=clipped.clip_rect;
            draws.push(json!([id(m.texture_id),[rect.left(),rect.top(),rect.right(),rect.bottom()],m.vertices.len()*20,STANDARD.encode(buf)]));
        }
        let sections:Vec<_>=game_ui::page_tabs(ctx).map(|(_,names)|names).unwrap_or_else(||game_ui::sections(ctx).into_iter().map(|s|s.title).collect());
        let free:Vec<_>=out.textures_delta.free.into_iter().map(id).collect();
        Ok(json!({"tex":tex,"draws":draws,"free":free,"sections":sections,"edits":changes,"warning":warning,"entry":entry,
            "again":out.viewport_output.get(&egui::ViewportId::ROOT).is_some_and(|v|v.repaint_delay.is_zero())}))
    }).await
}
