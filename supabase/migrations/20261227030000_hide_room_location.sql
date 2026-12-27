-- Sinh viên chỉ cần tên phòng. Tọa độ, bán kính và dải IP là dữ liệu chống gian lận:
-- biết chúng thì giả được vị trí. Máy chủ (service_role) vẫn đọc đủ; quản trị vẫn thêm, sửa, xóa được.
revoke select on public.rooms from authenticated;
grant select (id, name) on public.rooms to authenticated;
